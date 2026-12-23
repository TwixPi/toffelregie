'use strict';
// Toffels Regie fürs Stream Deck. Ohne Abhängigkeiten, läuft mit dem Node, das Stream Deck mitbringt.
// Bars füllen sich von selbst: Alle Tasten „Bar“ eines Geräts bekommen der Reihe nach eine Bar. Reichen sie nicht, wird die letzte zum Pfeil.
const net = require('net'),
  crypto = require('crypto'),
  fs = require('fs'),
  path = require('path'),
  http = require('http'),
  https = require('https');
const arg = (n) => {
  const i = process.argv.indexOf('-' + n);
  return i < 0 ? '' : process.argv[i + 1];
};
const PROTOKOLL = path.join(__dirname, '..', 'plugin.log'),
  log = (t) => {
    try {
      if (fs.existsSync(PROTOKOLL) && fs.statSync(PROTOKOLL).size > 2e5) fs.unlinkSync(PROTOKOLL);
      fs.appendFileSync(PROTOKOLL, new Date().toISOString() + ' ' + t + '\n');
    } catch {}
  };
process.on('uncaughtException', (e) => log('Fehler ' + e.stack));
process.on('unhandledRejection', (e) => log('Fehler ' + ((e && e.stack) || e)));
let ZUGANG = {};
try {
  ZUGANG = JSON.parse(fs.readFileSync(path.join(__dirname, 'zugang.json'), 'utf8'));
} catch {
  log('Kein Zugang im Plugin');
}

// ---------- Verbindung zur Stream-Deck-Software (kleiner WebSocket-Client, Node 20 hat noch keinen eigenen)
function verbinde(port, offen, nachricht) {
  const s = net.connect(+port, '127.0.0.1');
  let puffer = Buffer.alloc(0),
    da = false,
    teile = [];
  const sende = (op, d) => {
    const b = Buffer.from(d),
      n = b.length,
      k =
        n < 126
          ? Buffer.from([0x80 | op, 0x80 | n])
          : n < 65536
            ? Buffer.from([0x80 | op, 0xfe, n >> 8, n & 255])
            : Buffer.concat([
                Buffer.from([0x80 | op, 0xff, 0, 0, 0, 0]),
                (() => {
                  const x = Buffer.alloc(4);
                  x.writeUInt32BE(n);
                  return x;
                })(),
              ]),
      m = crypto.randomBytes(4),
      v = Buffer.allocUnsafe(n);
    for (let i = 0; i < n; i++) v[i] = b[i] ^ m[i & 3];
    s.write(Buffer.concat([k, m, v]));
  };
  s.on('connect', () =>
    s.write(
      `GET / HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
    ),
  );
  s.on('data', (d) => {
    puffer = Buffer.concat([puffer, d]);
    if (!da) {
      const i = puffer.indexOf('\r\n\r\n');
      if (i < 0) return;
      puffer = puffer.subarray(i + 4);
      da = true;
      offen();
    }
    for (;;) {
      if (puffer.length < 2) return;
      const op = puffer[0] & 15,
        fin = puffer[0] & 128;
      let n = puffer[1] & 127,
        o = 2;
      if (n === 126) {
        if (puffer.length < 4) return;
        n = puffer.readUInt16BE(2);
        o = 4;
      } else if (n === 127) {
        if (puffer.length < 10) return;
        n = Number(puffer.readBigUInt64BE(2));
        o = 10;
      }
      if (puffer.length < o + n) return;
      const x = puffer.subarray(o, o + n);
      puffer = puffer.subarray(o + n);
      if (op === 8) return s.end();
      if (op === 9) {
        sende(10, x);
        continue;
      }
      if (op === 10) continue;
      teile.push(Buffer.from(x));
      if (fin) {
        const t = Buffer.concat(teile).toString();
        teile = [];
        try {
          nachricht(JSON.parse(t));
        } catch (e) {
          log('Nachricht: ' + e.message);
        }
      }
    }
  });
  s.on('close', () => process.exit(0));
  s.on('error', (e) => {
    log('Stream Deck: ' + e.message);
    process.exit(1);
  });
  return (o) => {
    if (da) sende(1, JSON.stringify(o));
  };
}

// ---------- Verbindung zur Regie
let stand = null,
  lage = 'sucht';
const bilder = new Map();
function frage(art, pfad, daten, fertig) {
  const u = new URL(ZUGANG.adresse + pfad),
    q = (u.protocol === 'https:' ? https : http).request(
      u,
      {
        method: art,
        headers: {
          Authorization: 'Bearer ' + ZUGANG.schluessel,
          'User-Agent': 'ToffelsRegie-StreamDeck',
          ...(daten ? { 'Content-Type': 'application/json' } : {}),
        },
        timeout: 50000,
      },
      fertig,
    );
  q.on('timeout', () => q.destroy(Error('keine Antwort')));
  if (daten) q.write(JSON.stringify(daten));
  q.end();
  return q;
}
const ganz = (r) =>
  new Promise((g, f) => {
    const t = [];
    r.on('data', (d) => t.push(d));
    r.on('end', () => g(Buffer.concat(t)));
    r.on('error', f);
  });
function hoere() {
  if (!ZUGANG.schluessel) {
    lage = 'zugang';
    return male();
  }
  let weg = false;
  const nochmal = (ms) => {
    if (weg) return;
    weg = true;
    setTimeout(hoere, ms);
  };
  const q = frage('GET', '/deck/strom', null, (r) => {
    if (r.statusCode !== 200) {
      r.resume();
      lage = r.statusCode === 401 ? 'zugang' : 'weg';
      male();
      return nochmal(r.statusCode === 401 ? 30000 : 4000);
    }
    let t = '';
    r.setEncoding('utf8');
    r.on('data', (d) => {
      t += d;
      let i;
      while ((i = t.indexOf('\n\n')) >= 0) {
        const e = t.slice(0, i);
        t = t.slice(i + 2);
        if (e.startsWith('event: stand\n')) neu(JSON.parse(e.slice(e.indexOf('data: ') + 6)));
      }
    });
    r.on('end', () => {
      lage = 'weg';
      male();
      nochmal(3000);
    });
    r.on('error', () => {
      lage = 'weg';
      male();
      nochmal(3000);
    });
  });
  q.on('error', (e) => {
    if (lage !== 'weg') log('Regie: ' + e.message);
    lage = 'weg';
    male();
    nochmal(4000);
  });
}
async function neu(s) {
  stand = s;
  lage = 'da';
  male();
  for (const b of s.bars) {
    const k = b.id + b.bild;
    if (b.bild && !bilder.has(k)) {
      bilder.set(k, '');
      frage('GET', '/deck/bild/' + b.id + '?' + b.bild, null, async (r) => {
        const d = await ganz(r);
        if (r.statusCode === 200) bilder.set(k, 'data:image/jpeg;base64,' + d.toString('base64'));
        else bilder.delete(k);
        male();
      }).on('error', () => bilder.delete(k));
    }
  }
}
const tu = (d) =>
  new Promise((g) =>
    frage('POST', '/deck/tun', d, async (r) => {
      let o = {};
      try {
        o = JSON.parse(await ganz(r));
      } catch {}
      g(r.statusCode === 200 ? { ...o, ok: true } : { fehler: o.fehler || 'Das ging nicht.' });
    }).on('error', () => g({ fehler: 'Keine Verbindung.' })),
  );

// ---------- Tasten
const tasten = new Map(),
  seiten = new Map(),
  P = 'dev.twixpi.toffelregie.';
let sende = () => {};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
function zeilen(t, max) {
  const w = t
      .replace(/-/g, '-\u200b')
      .split(/[\s\u200b]+/)
      .filter(Boolean),
    l = [''];
  for (const x of w) {
    const a = l[l.length - 1],
      v = a ? (a.endsWith('-') ? a + x : a + ' ' + x) : x;
    if (v.length <= max || !a) l[l.length - 1] = v;
    else l.push(x);
  }
  if (l.length > 3) l.length = 3;
  return l.map((x) => (x.length > max + 3 ? x.slice(0, max + 2) + '…' : x));
}
const text = (t, y, g, f = '#fff', max = 13) => {
  const l = zeilen(t, max),
    h = g * 1.12,
    laenge = Math.max(...l.map((x) => x.length)),
    gr = Math.min(g, Math.floor(218 / Math.max(laenge, 1)));
  return l
    .map(
      (x, i) =>
        `<text x="72" y="${y - (l.length - 1 - i) * h}" font-family="Segoe UI,Arial,sans-serif" font-size="${gr}" font-weight="700" fill="${f}" text-anchor="middle">${esc(x)}</text>`,
    )
    .join('');
};
const taste = (k) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="144" height="144" viewBox="0 0 144 144"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="0.55" stop-color="#000" stop-opacity="0.75"/><stop offset="1" stop-color="#000" stop-opacity="0.95"/></linearGradient></defs>${k}</svg>`;
const farbe = (s) => `hsl(${[...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)},45%,28%)`;
const pfeil = (n, g) =>
  taste(
    `<rect width="144" height="144" fill="#15171d"/><path d="M52 34 L94 66 L52 98 Z" fill="#e5213f"/>${text(`Seite ${n}/${g}`, 130, 20)}`,
  );
const leer = () => taste('<rect width="144" height="144" fill="#0b0c10"/>');
const info = (a, b) =>
  taste(
    `<rect width="144" height="144" fill="#15171d"/><circle cx="72" cy="34" r="12" fill="#e5213f"/>${text(a, b ? 82 : 104, 21)}${b ? text(b, b.length > 16 ? 126 : 112, 16, '#a9afbf', 16) : ''}`,
  );
function barTaste(b, an, druck) {
  const i = bilder.get(b.id + b.bild);
  return taste(
    `<rect width="144" height="144" fill="${farbe(b.name)}"/>${i ? `<image x="0" y="0" width="144" height="144" xlink:href="${i}" href="${i}"/>` : ''}<rect y="68" width="144" height="76" fill="url(#s)"/>${text(b.name, 130, 20)}${an ? '<rect x="4" y="4" width="136" height="136" rx="16" fill="none" stroke="#4fd6a8" stroke-width="8"/><circle cx="118" cy="26" r="15" fill="#4fd6a8"/><path d="M110 26 L116 32 L126 20" fill="none" stroke="#06251b" stroke-width="5"/>' : druck ? '<rect x="4" y="4" width="136" height="136" rx="16" fill="none" stroke="#ffd24a" stroke-width="8"/>' : ''}`,
  );
}
const frageTaste = (n) =>
  taste(
    `<rect width="144" height="144" fill="#5a0f1c"/><path d="M44 30 H100 V44 H44 Z M50 50 H94 V78 H50 Z M62 58 H82" fill="none" stroke="#fff" stroke-width="6"/>${text('Archivieren?', 104, 19)}${text(n, 128, 14, '#f3c6cd', 18)}`,
  );
const grafik = {};
for (const n of ['wechsler', 'merken', 'regie', 'archiv'])
  try {
    grafik[n] = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'imgs', n + '@2x.png')).toString('base64');
  } catch {}
const mitBild = (n, t, u) =>
  taste(
    `<rect width="144" height="144" fill="#15171d"/><image x="0" y="0" width="144" height="144" xlink:href="${grafik[n]}" href="${grafik[n]}"/><rect y="68" width="144" height="76" fill="url(#s)"/>${text(t, u ? 112 : 130, 20)}${u ? text(u, 132, 14, '#c9cede', 20) : ''}`,
  );
const fehltext = () =>
  lage === 'zugang'
    ? info('Neu laden', 'Webseite, Einrichten')
    : lage === 'sucht'
      ? info('Verbinde …')
      : info('Keine', 'Verbindung');
function zeig(t, svg) {
  if (t.hinweis && Date.now() < t.hinweis.bis) svg = info(t.hinweis.a, t.hinweis.b);
  if (t.svg === svg) return;
  t.svg = svg;
  sende({
    event: 'setImage',
    context: t.c,
    payload: { image: 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(svg), target: 0 },
  });
}
// Welche Bar auf welcher Taste liegt: von oben links nach unten rechts
function belegung(geraet) {
  const t = [...tasten.values()]
      .filter((x) => x.a === P + 'bar' && x.g === geraet && x.o)
      .sort((a, b) => a.o.row - b.o.row || a.o.column - b.o.column),
    b = stand ? stand.bars : [],
    plan = new Map();
  if (!t.length) return plan;
  if (b.length <= t.length) {
    t.forEach((x, i) => plan.set(x.c, b[i] ? { bar: b[i] } : {}));
    return plan;
  }
  const je = Math.max(1, t.length - 1),
    g = Math.ceil(b.length / je),
    s = (seiten.get(geraet) || 0) % g;
  t.forEach((x, i) =>
    plan.set(x.c, i === t.length - 1 && t.length > 1 ? { pfeil: true, s, g } : b[s * je + i] ? { bar: b[s * je + i] } : {}),
  );
  return plan;
}
function male() {
  const an = lage === 'da' && stand,
    name = an ? (stand.bars.find((b) => b.id === stand.an) || {}).name || '' : '';
  for (const g of new Set([...tasten.values()].map((t) => t.g))) {
    const p = belegung(g);
    for (const t of tasten.values()) {
      if (t.g !== g) continue;
      if (!an) {
        zeig(t, fehltext());
        continue;
      }
      if (t.a === P + 'bar') {
        const x = p.get(t.c);
        zeig(
          t,
          !x
            ? leer()
            : x.pfeil
              ? pfeil(x.s + 1, x.g)
              : x.bar
                ? t.frage === x.bar.id
                  ? frageTaste(x.bar.name)
                  : barTaste(x.bar, x.bar.id === stand.an, t.druck === x.bar.id)
                : leer(),
        );
      } else if (t.a === P + 'regie') zeig(t, mitBild('regie', 'Barregie', name));
      else if (t.a === P + 'zurueck')
        zeig(
          t,
          taste(
            '<rect width="144" height="144" fill="#15171d"/><path d="M66 34 L36 60 L66 86 M38 60 H108" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>' +
              text('Zurück', 126, 20),
          ),
        );
      else if (t.a === P + 'archiv')
        zeig(t, mitBild('archiv', 'Archiv', stand.archiv ? stand.archiv + (stand.archiv === 1 ? ' Bar' : ' Bars') : 'leer'));
      else if (t.a === P + 'wechsler') zeig(t, mitBild('wechsler', 'Nächste Bar', name));
      else if (t.a === P + 'merken')
        zeig(t, stand.obs ? mitBild('merken', 'Platz merken', name) : info('Platz merken', 'OBS nicht da'));
    }
  }
}
function sage(t, a, b) {
  t.hinweis = { a, b, bis: Date.now() + 2600 };
  male();
  setTimeout(male, 2700);
}
// Seite „Barregie“: ein mitgeliefertes Profil je Stream-Deck-Größe. Ohne Profilnamen geht es zurück zum vorigen
const GROESSEN = { 0: 'Stream Deck', 1: 'Mini', 2: 'XL', 3: 'Mobile', 7: 'Plus', 9: 'Neo', 13: 'Plus XL' },
  geraete = new Map();
const blaettern = (g, auf) =>
  sende({
    event: 'switchToProfile',
    context: arg('pluginUUID'),
    device: g,
    payload: auf ? { profile: 'profile/Barregie ' + GROESSEN[geraete.get(g)] } : {},
  });
async function gedrueckt(t) {
  if (t.a === P + 'zurueck') return blaettern(t.g, false);
  if (t.a === P + 'regie') {
    if (GROESSEN[geraete.get(t.g)]) return blaettern(t.g, true);
    sende({ event: 'showAlert', context: t.c });
    return sage(t, 'Geht hier nicht', 'Nimm die Taste Bar');
  }
  if (lage !== 'da') return sende({ event: 'showAlert', context: t.c });
  let d;
  if (t.a === P + 'archiv') return sende({ event: 'openUrl', payload: { url: ZUGANG.adresse + '/#archiv' } });
  if (t.a === P + 'bar') {
    const x = belegung(t.g).get(t.c);
    if (!x) return;
    if (x.pfeil) {
      seiten.set(t.g, (x.s + 1) % x.g);
      return male();
    }
    if (!x.bar) return;
    if (t.frage) {
      const id = t.frage;
      t.frage = '';
      clearTimeout(t.fragezeit);
      male();
      const e = await tu({ tat: 'archiv', id });
      if (e.fehler) {
        sende({ event: 'showAlert', context: t.c });
        sage(t, 'Ging nicht', e.fehler);
      }
      return;
    }
    if (x.bar.id === stand.an) {
      if (t.regie) blaettern(t.g, false);
      return;
    }
    d = { tat: 'bar', id: x.bar.id };
    t.druck = x.bar.id;
    male();
  } else d = { tat: t.a === P + 'merken' ? 'merken' : 'weiter' };
  const e = await tu(d);
  t.druck = '';
  if (e.fehler) {
    sende({ event: 'showAlert', context: t.c });
    sage(t, 'Ging nicht', e.fehler);
  } else if (d.tat === 'merken') sende({ event: 'showOk', context: t.c });
  else if (t.regie) setTimeout(() => blaettern(t.g, false), 700);
  male();
}
// Kurz drücken zählt beim Loslassen. Wer eine Bar lange hält, wird gefragt, ob sie ins Archiv soll
function runter(t) {
  clearTimeout(t.halten);
  t.lang = false;
  if (t.a !== P + 'bar' || t.frage || lage !== 'da') return;
  const x = belegung(t.g).get(t.c);
  if (!x || !x.bar) return;
  const id = x.bar.id;
  t.halten = setTimeout(() => {
    t.lang = true;
    t.frage = id;
    male();
    clearTimeout(t.fragezeit);
    t.fragezeit = setTimeout(() => {
      t.frage = '';
      male();
    }, 5000);
  }, 700);
}
function hoch(t) {
  clearTimeout(t.halten);
  if (t.lang) {
    t.lang = false;
    return;
  }
  gedrueckt(t);
}
try {
  for (const g of JSON.parse(arg('info')).devices || []) geraete.set(g.id, g.type);
} catch {}
sende = verbinde(
  arg('port'),
  () => {
    sende({ event: arg('registerEvent'), uuid: arg('pluginUUID') });
    hoere();
  },
  (m) => {
    if (m.event === 'willAppear') {
      tasten.set(m.context, {
        c: m.context,
        a: m.action,
        g: m.device,
        regie: !!(m.payload.settings || {}).regie,
        o: m.payload.isInMultiAction ? null : m.payload.coordinates,
        svg: '',
      });
      male();
    } else if (m.event === 'willDisappear') {
      const t = tasten.get(m.context);
      if (t) {
        clearTimeout(t.halten);
        clearTimeout(t.fragezeit);
      }
      tasten.delete(m.context);
      male();
    } else if (m.event === 'deviceDidConnect') geraete.set(m.device, m.deviceInfo.type);
    else if (m.event === 'keyDown' || m.event === 'keyUp') {
      const t = tasten.get(m.context);
      if (t) m.event === 'keyDown' ? runter(t) : hoch(t);
    }
  },
);
