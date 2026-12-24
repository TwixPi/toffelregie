// Toffels Regie, der Webteil: Anmeldung, Rechte, Auslieferung. Ohne Abhängigkeiten.
// Der Kern (Bars, Plätze, Befehle) steht in regie.js. Wer rein darf, entscheidet allein die Liste „leute“ im Stand.
const http = require('http'),
  fs = require('fs'),
  path = require('path'),
  c = require('crypto'),
  { pipeline } = require('stream');
const { zufall, hash, gleich, text } = require('./regie.js');

const { LOKAL, PORT, BASIS, BUEHNE, KANAL, BESITZER, HELFER, HELFERNAME, BETREIBER, QUELLE, CID, GEHEIM, IPKOPF, DATEN, MATERIAL } = require('./einstellungen.js');
const ERSATZ = require('./ersatz.js');

// Je Bereich ein Kern mit eigenem Stand, eigenen Schlüsseln und eigenen Verbindungen: '' ist der des Streamers, dazu kommen eigene von Chefs (eigenes.js).
// Immer nur eine Verbindung je Bereich steuert. So kommen sich zwei OBS nie in die Quere
const kerne = new Map();
function kernBauen(uid, daten) {
  const k = {
    uid,
    daten,
    obs: new Set(), // {a, art, k, darf}
    einzeln: new Set(), // Links für einzelne Szenen: {a, id, s, k, zuletzt}
    steuert: null, // Befehle an OBS bekommt nur die eine Verbindung, die sich mit dem Steuer-Schlüssel ausgewiesen hat
  };
  const leitung = { alle: () => anAlle(), obs: (d) => k.steuert && sende(k.steuert.a, 'obs', d) };
  k.R = require('./regie.js')({ daten, material: MATERIAL, besitzer: BESITZER, kanal: KANAL, helfer: HELFER, helfername: HELFERNAME, lokal: LOKAL, buehne: BUEHNE, leitung });
  kerne.set(uid, k);
  return k;
}
const HAUPT = kernBauen('', DATEN),
  R = HAUPT.R;
const { Z, B, TUN, notiere, merke } = R;
const EIGENE = require('./eigenes.js')(DATEN);
for (const uid of EIGENE.alle()) kernBauen(uid, EIGENE.ort(uid));
// Ein eigener Bereich gilt nur, solange sein Besitzer Chef ist
const kernGilt = (k) => !k.uid || istChef(person(k.uid)),
  meinKern = (p) => (istChef(p) && kerne.get(p.id)) || null,
  kernMit = (schluessel) => [...kerne.values()].find((k) => gleich(schluessel, k.R.Z.schluessel) && kernGilt(k));
process.on('SIGTERM', () => {
  for (const k of kerne.values()) k.R.schreibe();
  process.exit(0);
});

// ---------- Passwort. Auf dem Server liegt nur Salz und Prüfsumme (DATEN/passwort.json)
const PWDATEI = path.join(DATEN, 'passwort.json');
const pwLesen = () => {
  try {
    return JSON.parse(fs.readFileSync(PWDATEI, 'utf8'));
  } catch {
    return null;
  }
};
// Kennzeichen des jetzigen Passworts. Alles, was mit einem früheren angemeldet wurde, gilt sofort nicht mehr
let pwStand = { zeit: -1, marke: '' };
function pwMarke() {
  let zeit = 0;
  try {
    zeit = fs.statSync(PWDATEI).mtimeMs;
  } catch {}
  if (zeit !== pwStand.zeit) {
    const p = pwLesen();
    pwStand = { zeit, marke: p ? hash('marke' + p.salz + p.hash + (p.aus || '')).slice(0, 20) : 'keins' };
  }
  return pwStand.marke;
}
// „selbst“: Toffel hat es auf der Seite selbst gesetzt, dann kennt es sonst niemand. „aus“: Anmelden geht nur noch mit Twitch
const pwSetzen = (o) => {
  fs.writeFileSync(PWDATEI + '.neu', JSON.stringify(o), { mode: 0o600 });
  fs.renameSync(PWDATEI + '.neu', PWDATEI);
};
const pwGilt = (x) => !x.pw || x.pw === pwMarke();
const passwortOk = (p) =>
  new Promise((g) => {
    const z = pwLesen();
    if (!z || z.aus || !z.hash) return g(false);
    c.scrypt(p, String(z.salz), 32, (e, h) => g(!e && gleich(h.toString('hex'), z.hash)));
  });
// Bremse: 8 Versuche je Adresse in 15 Minuten, 600 insgesamt
const pwfehl = new Map();
let pwlaeuft = 0;
const pwzahl = (k) => {
  const j = Date.now(),
    l = (pwfehl.get(k) || []).filter((t) => j - t < 9e5);
  if (l.length) pwfehl.set(k, l);
  else pwfehl.delete(k);
  return l.length;
};
const pwFehlversuch = (k) => pwfehl.set(k, [...(pwfehl.get(k) || []), Date.now()]);
setInterval(() => [...pwfehl.keys()].forEach(pwzahl), 9e5).unref();

// ---------- Wer ist da, wer darf was
const KEKS = LOKAL ? 'regie' : '__Host-regie',
  STARTKEKS = LOKAL ? 'regiestart' : '__Host-regiestart';
const cookie = (q, n) => (new RegExp('(?:^|;\\s*)' + n + '=([\\w.-]+)').exec(q.headers.cookie || '') || [])[1];
const setzeCookie = (n, w, s) => `${n}=${w}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${s}${LOKAL ? '' : '; Secure'}`;
const person = (id) => (Object.hasOwn(Z.leute, id) ? { id, ...Z.leute[id] } : null);
const darfRein = (p) => !!p && p.stand === 'erlaubt',
  istChef = (p) => darfRein(p) && (p.rolle === 'chef' || p.id === BESITZER);
function wer(q) {
  const k = cookie(q, KEKS);
  if (!k) return null;
  const h = hash(k),
    s = Object.hasOwn(Z.sitzungen, h) && Z.sitzungen[h];
  if (!s || s.bis < Date.now() || !pwGilt(s)) return null;
  const p = person(s.id);
  return p && { ...p, h, pw: s.pw, imProtokoll: p.name + (s.pw ? ' (mit Passwort)' : '') };
}
function sitzung(id, pw) {
  const j = Date.now(),
    k = zufall(32);
  for (const [h, s] of Object.entries(Z.sitzungen)) if (s.bis < j || !pwGilt(s)) delete Z.sitzungen[h];
  Z.sitzungen[hash(k)] = { id, bis: j + 30 * 864e5, ...(pw ? { pw } : {}) };
  merke();
  return setzeCookie(KEKS, k, 30 * 86400);
}
// Wird jemand aus der Liste entfernt, verschwindet auch sein eigener Bereich
function bereichWeg(uid) {
  const k = uid && kerne.get(uid);
  if (!k) return;
  for (const o of [...k.obs, ...k.einzeln]) o.a.end();
  k.R.zu();
  kerne.delete(uid);
  fs.rmSync(EIGENE.ort(uid), { recursive: true, force: true });
}
function anmelden(id, name) {
  if (!Object.hasOwn(Z.leute, id)) {
    if (Object.values(Z.leute).filter((x) => x.stand === 'wartet').length >= 100) return null;
    Z.leute[id] = { stand: 'wartet', rolle: 'helfer', seit: Date.now() };
  }
  Object.assign(Z.leute[id], { name: text(name, 30), zuletzt: Date.now() });
  const k = sitzung(id);
  if (Z.leute[id].stand === 'erlaubt') notiere(Z.leute[id].name, 'Mit Twitch angemeldet');
  anAlle();
  return k;
}
// Überall raus: Anmeldungen, Stream Decks und der KI-Schlüssel einer Person enden sofort
function rauswerfen(id, ausser) {
  if (Z.api.von === id) Z.api = { hash: '', live: false, zeit: 0, von: '' };
  for (const [h, s] of Object.entries(Z.sitzungen)) if (s.id === id && h !== ausser) delete Z.sitzungen[h];
  Z.decks = Z.decks.filter((d) => d.uid !== id);
}
Object.assign(TUN, {
  zugriff: {
    chef: true,
    f(d, p) {
      const x = Object.hasOwn(Z.leute, String(d.id)) && Z.leute[d.id];
      if (!x) throw 0;
      if (d.id === BESITZER) throw 'Toffel kann man nicht aussperren.';
      if (d.id === p.id) throw 'Dich selbst kannst du nicht ändern.';
      if (d.tat === 'erlauben') x.stand = 'erlaubt';
      else if (d.tat === 'sperren') {
        x.stand = 'gesperrt';
        x.rolle = 'helfer';
        rauswerfen(d.id);
      } else if (d.tat === 'chef' || d.tat === 'helfer') {
        x.rolle = d.tat;
        if (d.tat === 'helfer') {
          Z.decks = Z.decks.filter((k) => k.uid !== d.id);
          if (Z.api.von === d.id) Z.api = { hash: '', live: false, zeit: 0, von: '' };
        }
      } else if (d.tat === 'loeschen') {
        rauswerfen(d.id);
        bereichWeg(d.id);
        delete Z.leute[d.id];
        return `${x.name} aus der Liste entfernt`;
      } else throw 0;
      return `${x.name}: ${{ erlauben: 'Zugriff erlaubt', sperren: 'gesperrt', chef: 'ist jetzt Chef', helfer: 'ist jetzt Helfer' }[d.tat]}`;
    },
  },
  ueberall: {
    f(d, p) {
      rauswerfen(p.id, p.h);
      return 'Alle eigenen anderen Geräte, Stream Decks und der eigene KI-Schlüssel abgemeldet';
    },
  },
  deckweg: {
    chef: true,
    f(d) {
      const x = Z.decks.find((x) => x.hash.slice(0, 12) === d.id);
      if (!x) throw 0;
      Z.decks = Z.decks.filter((y) => y !== x);
      return 'Stream Deck getrennt: ' + x.name;
    },
  },
  // Danach kommt niemand mehr mit einem Passwort rein, nur noch über Twitch
  pwaus: {
    besitzer: true,
    f() {
      pwSetzen({ salz: zufall(12), hash: '', aus: true, selbst: true });
      return 'Anmelden mit Passwort abgeschaltet';
    },
  },
  // Eigene Links darf jeder für seinen eigenen Bereich neu machen, die des Streamers nur er selbst
  neuelinks: {
    besitzer: true,
    f(d, p, k) {
      k.R.Z.schluessel = zufall(24);
      k.R.Z.steuer = zufall(24);
      for (const o of [...k.obs]) o.a.end();
      k.obs.clear();
      k.steuert = null;
      k.R.obsWeg();
      if (!k.uid) KIZUGANG.weg();
      return 'Neue OBS-Links gemacht';
    },
  },
  meinobs: {
    chef: true,
    f(d, p) {
      if (p.id === BESITZER) throw 'Das hier ist schon dein Bereich.';
      if (kerne.has(p.id)) throw 'Deinen eigenen Bereich gibt es schon.';
      if (kerne.size > 5) throw 'Mehr eigene Bereiche gehen nicht.';
      kernBauen(p.id, EIGENE.anlegen(p.id, Z));
      return 'Eigener Bereich für das eigene OBS angelegt';
    },
  },
  // Einmal-Code, mit dem Toffels KI die Regie in OBS einbaut. Steht nur in dieser einen Antwort
  kicode: {
    besitzer: true,
    f: () => ({ sagt: 'Einmal-Code für die eigene KI gemacht', antwort: { ok: true, code: KIZUGANG.neu() } }),
  },
});

const KIZUGANG = require('./kizugang.js')({
  basis: BASIS,
  kanal: KANAL,
  notiere,
  link: () => `${BASIS}/o/aufzug#${Z.schluessel}.${Z.steuer}`,
  // Damit seine KI nachsehen kann, ob es läuft: Zahlen und Kennungen, keine Namen von Szenen oder Quellen
  lage: () => ({
    ok: true,
    verbunden: R.B.da,
    grund: R.B.da ? '' : R.B.lage || 'weg',
    szene: R.B.art || 'andere',
    neueDateiNoetig: R.B.datei > 0 && R.B.datei < R.DATEIFASSUNG,
    barLaeuft: Z.kulisse ? R.barvoll(Z.kulisse).name : '',
    quellenOffen: { bar: artDa('bar'), hinten: artDa('hinten'), aufzug: artDa('aufzug'), gameplayBeta: artDa('spiel'), hochkantBeta: artDa('hoch') },
    avatarAusgemessen: !!(Z.frei.avatar && Z.frei.avatar.m),
    freigegeben: { avatar: !!Z.frei.avatar, bildschirm: !!Z.frei.spiel, alerts: Z.frei.alerts.length },
    plaetzeInDerBar: R.B.quellen.filter((q) => q.ort === 'bar').map(({ id, x, y, b, h }) => ({ was: id, x, y, breite: b, hoehe: h })),
  }),
});

// ---------- Ströme: Dashboards, Einblendungen in OBS, Stream Decks
const dash = new Set(), // {a, uid, h, mein}
  decks = new Map(); // Antwort -> Prüfsumme des Schlüssels
// Auf eine Leitung, die gerade zugeht, nichts mehr schreiben: Das wäre ein Fehler, der den ganzen Server beendet
const roh = (a, t) => a.writableEnded || a.destroyed || a.write(t);
const sende = (a, n, d) => roh(a, `event: ${n}\ndata: ${JSON.stringify(d)}\n\n`);
const artDa = (art, k = HAUPT) => [...k.obs].filter((o) => o.art === art).length;
function uebernimm(k, o) {
  if (k.steuert) sende(k.steuert.a, 'rolle', { steuert: false });
  k.steuert = o;
  if (!o) return;
  Object.assign(o, { seit: Date.now(), marke: zufall(9) });
  sende(o.a, 'rolle', { steuert: true, marke: o.marke });
  k.R.nachholen(); // was in der Zwischenzeit passiert ist, muss diese Verbindung noch stellen
}
const einblendung = (k, steuer) => k.R.einblendung(steuer, { fassung: VER, hinten: artDa('hinten', k) > 0, aufzug: artDa('aufzug', k) > 0 });
// Was ein Dashboard sieht. k: der Bereich, der dort gerade offen ist
function fuer(p, k) {
  const chef = istChef(p);
  const s = {
    ...einblendung(k, false),
    ...k.R.dashboard(chef),
    mein: !!k.uid, // zeigt gerade den eigenen Bereich
    ich: { id: p.id, name: p.name, chef },
    obs: Object.fromEntries(['bar', 'spiel', 'hinten', 'aufzug', 'hoch'].map((a) => [a, artDa(a, k)])),
    chatda: irc.da,
    kanal: KANAL,
    buehne: BUEHNE,
  };
  if (!chef) return s;
  s.meinda = kerne.has(p.id);
  s.api = { an: !!Z.api.hash, live: Z.api.live, zeit: Z.api.zeit };
  s.leute = Object.entries(Z.leute).map(([id, x]) => ({
    id,
    name: x.name,
    stand: x.stand,
    rolle: x.rolle,
    besitzer: id === BESITZER,
    da: [...dash].some((d) => d.uid === id),
  }));
  s.decks = Z.decks.map((d) => ({ id: d.hash.slice(0, 12), name: d.name, seit: d.seit, da: [...decks.values()].includes(d.hash) }));
  // Links für einzelne Szenen dürfen alle Chefs haben: Sie zeigen nur die Szene und können sonst nichts
  s.szenenlinks = k.R.alleBars().map((id) => ({
    id,
    name: k.R.barvoll(id).name,
    link: einzelLink(k, id),
    hoch: (s.hoch[id]?.ansichten || []).map((h) => ({ id: 'hoch-' + h.key, name: h.name, link: einzelLink(k, 'hoch-' + h.key) })),
  }));
  // Die OBS-Links sieht nur, wem der Bereich gehört. Die Schlüssel stehen hinter dem #: Dieser Teil geht nie an einen Server und steht darum in keinem Protokoll
  if (p.id === (k.uid || BESITZER)) {
    const { schluessel, steuer } = k.R.Z;
    s.obslinks = Object.fromEntries(['bar', 'spiel', 'hinten'].map((a) => [a, `${BASIS}/o/${a}#${schluessel}`]));
    s.steuerlink = `${BASIS}/o/aufzug#${schluessel}.${steuer}`;
  }
  if (p.id === BESITZER) {
    s.passwort = pwLesen()?.aus ? 'aus' : pwLesen()?.selbst ? 'selbst' : 'fremd';
  }
  return s;
}
// Eine einzelne Szene: nur ihr Bild. Geschickt wird nur, wenn sich daran etwas ändert
function anEinzeln(o) {
  const { R } = o.k;
  if (!kernGilt(o.k) || !R.einzelIds().includes(o.id) || !gleich(o.s, R.einzelSchluessel(o.id))) {
    o.k.einzeln.delete(o);
    return o.a.end(); // Szene gelöscht oder neuer Link: Die Seite fragt noch mal, bekommt nein und wird leer
  }
  const s = { fassung: VER, szene: R.einzel(o.id) },
    j = JSON.stringify(s);
  if (j === o.zuletzt) return;
  o.zuletzt = j;
  sende(o.a, 'stand', { ...s, jetzt: Date.now() });
}
const einzelLink = (k, id) => `${BASIS}/o/szene/${id}#${k.R.einzelSchluessel(id)}`;
function anAlle() {
  for (const k of kerne.values()) k.R.merke();
  for (const [a, h] of decks) {
    const d = Z.decks.find((d) => d.hash === h);
    if (d && deckDarf(d)) sende(a, 'stand', deckstand());
    else {
      a.end();
      decks.delete(a);
    }
  }
  for (const d of [...dash]) {
    const p = person(d.uid),
      s = Z.sitzungen[d.h];
    if (darfRein(p) && s && pwGilt(s)) sende(d.a, 'stand', fuer(p, (d.mein && meinKern(p)) || HAUPT));
    else {
      sende(d.a, 'raus', {});
      d.a.end();
      dash.delete(d);
    }
  }
  for (const k of kerne.values()) {
    if (!kernGilt(k)) {
      for (const o of [...k.obs]) o.a.end();
      k.obs.clear();
      k.steuert = null;
      k.R.obsWeg();
    }
    for (const o of k.obs) sende(o.a, 'stand', einblendung(k, o === k.steuert));
    for (const o of [...k.einzeln]) anEinzeln(o);
  }
}
const puls = setInterval(() => {
  for (const a of [...[...dash].map((d) => d.a), ...decks.keys(), ...[...kerne.values()].flatMap((k) => [...k.obs, ...k.einzeln]).map((o) => o.a)]) roh(a, ': da\n\n');
}, 20000);
puls.unref();
// Die Datei meldet sich alle 5 Sekunden. Bleibt das 15 Sekunden aus, hängt die Verbindung: Dann übernimmt die nächste mit demselben Schlüssel
setInterval(() => {
  let neu = false;
  for (const k of kerne.values()) {
    if (k.steuert && Date.now() - Math.max(k.R.B.zeit, k.steuert.seit) > 15000) {
      const andere = [...k.obs].find((x) => x.darf && x !== k.steuert);
      if (k.R.B.da || andere) {
        k.R.obsWeg();
        if (andere) uebernimm(k, andere);
        neu = true;
      }
    }
    if (k.R.timerAb()) neu = true;
  }
  if (neu) anAlle();
}, 5000).unref();
function strom(q, a, rein, raus) {
  a.writeHead(200, { ...KOPF, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
  a.on('error', () => {});
  a.write('retry: 3000\n\n');
  rein();
  q.on('close', raus);
}

// ---------- Chat. Im Dashboard sofort, im Bild erst nach 3 Sekunden: So lange haben AutoMod und Mods Zeit, etwas zu löschen
const VERZUG = LOKAL ? 150 : 3000,
  chat = [];
const icons = require('./icons.js')({ cid: CID, geheim: GEHEIM, kanal: BESITZER });
const insBild = (n, d) => kerne.forEach((k) => k.obs.forEach((o) => sende(o.a, n, d))),
  insDash = (n, d) => dash.forEach((x) => sende(x.a, n, d));
function chatRein(m) {
  Object.assign(m, { abz: icons.abzeichen(m.abz), mehr: icons.mehr(m.text), zeit: Date.now() });
  chat.push(m);
  // Mindestens die letzte Minute behalten: Bei einer Flut käme sonst manches nie ins Bild, und Gelöschtes ließe sich dort nicht mehr wegnehmen
  while (chat.length > 60 && (chat.length > 3000 || Date.now() - chat[0].zeit > 60000)) chat.shift();
  insDash('chat', m);
  setTimeout(() => chat.includes(m) && insBild('chat', m), VERZUG);
}
function chatRaus(f) {
  for (let i = chat.length; i--;)
    if (f(chat[i])) {
      for (const an of [insBild, insDash]) an('chatweg', { id: chat[i].id });
      chat.splice(i, 1);
    }
}
const irc = require('./chat.js')({
  kanal: KANAL,
  chatRein,
  chatRaus,
  lage(da) {
    // War die Verbindung weg, kann eine Löschung verpasst worden sein. Dann lieber alles aus dem Bild nehmen
    if (!da) chatRaus(() => true);
    setImmediate(anAlle);
  },
});

// ---------- Stream Deck: eigener Schlüssel je Plugin, gespeichert nur als Prüfsumme. Darf Bars wechseln, archivieren und den Platz merken, sonst nichts
const DECK = require('./deck.js');
const deckDarf = (d) => pwGilt(d) && istChef(person(d.uid));
const deckOk = (t) => {
  const h = hash(String(t)),
    d = Z.decks.find((d) => gleich(d.hash, h));
  return d && deckDarf(d) ? d : null;
};
const deckbild = (id) => {
  const f = R.FEST[id] ? path.join(MATERIAL, 'bars', `deck-${id}.jpg`) : path.join(DATEN, 'szenen', R.eigen(id).ordner, 'vorschau.jpg');
  try {
    const st = fs.statSync(f);
    return st.size < 4e5 ? { f, v: st.size.toString(36) + Math.round(st.mtimeMs).toString(36) } : null;
  } catch {
    return null;
  }
};
const deckstand = () => ({
  an: Z.kulisse,
  obs: B.da,
  bars: R.aktive().map((id) => ({ id, name: R.barvoll(id).name, bild: deckbild(id)?.v || '' })),
  archiv: Z.archiv.length,
});
const DECKTUN = {
  bar(d) {
    if (!R.aktive().includes(String(d.id))) throw 'Diese Bar gibt es nicht mehr.';
    R.stelleBar(String(d.id));
    return 'Bar gewechselt: ' + R.kulisse().name;
  },
  weiter: () => R.weiter(),
  archiv: (d) => TUN.archiv.f({ id: d.id, an: true }),
  merken: () => TUN.boxholen.f({}),
};
async function deck(q, a, u, d) {
  let m;
  // Merken, dass dieser Schlüssel wirklich in einem Plugin steckt (höchstens einmal am Tag auf die Platte)
  if (!d.zuletzt || Date.now() - d.zuletzt > 864e5) {
    d.zuletzt = Date.now();
    R.merke();
  }
  if (q.method === 'GET' && u === '/deck/strom') {
    if (decks.size >= 20) return json(a, 429, { fehler: 'Zu viele Verbindungen.' });
    const rein = () => {
      decks.set(a, d.hash);
      anAlle();
    };
    return strom(q, a, rein, () => {
      decks.delete(a);
      anAlle();
    });
  }
  if (q.method === 'GET' && (m = /^\/deck\/bild\/([\w-]{3,20})$/.exec(u)) && R.alleBars().includes(m[1])) {
    const b = deckbild(m[1]);
    return b ? datei(a, b.f, 'image/jpeg', 'private, max-age=86400') : json(a, 404, {});
  }
  if (q.method === 'POST' && u === '/deck/tun') {
    let e;
    try {
      e = JSON.parse(await koerper(q, 2000));
      if (!Object.hasOwn(DECKTUN, String(e.tat))) throw 0;
    } catch {
      return json(a, 400, { fehler: 'Unbekannter Befehl.' });
    }
    try {
      const w = DECKTUN[e.tat](e);
      notiere(`Stream Deck (${d.name})`, w);
      anAlle();
      return json(a, 200, { ok: true, text: w });
    } catch (x) {
      if (x instanceof Error) console.error('Deck:', x);
      return json(a, 400, { fehler: typeof x === 'string' ? x : 'Das ging nicht.' });
    }
  }
  return json(a, 404, { fehler: 'Das gibt es hier nicht.' });
}

// ---------- API und MCP für Toffels KI
const KI = require('./schnittstelle.js')({ basis: BASIS, kanal: KANAL, bar: R.ki });
// Gilt nur, solange der, der den Schlüssel gemacht hat, selbst noch Chef ist
const apiOk = (t) => !!Z.api.hash && gleich(hash(String(t)), Z.api.hash) && pwGilt(Z.api) && istChef(person(Z.api.von));

// ---------- Web: Kleinkram
const TYP = {
  '.woff2': 'font/woff2',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
};
const EMOTES = 'https://static-cdn.jtvnw.net https://cdn.7tv.app https://cdn.betterttv.net https://cdn.frankerfacez.com';
// rahmen: wer unsere Seite einbetten darf. null heißt jeder, nötig für die Datei auf Toffels PC (file:// lässt sich hier nicht eintragen)
const CSP = (rahmen, player = '') =>
  `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: ${EMOTES}; font-src 'self'; connect-src 'self'; ` +
  `frame-src 'self' ${BUEHNE}${player}; form-action 'self'; base-uri 'none'${rahmen ? '; frame-ancestors ' + rahmen : ''}`;
const KOPF = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': CSP("'none'"),
};
const PRIVAT = { 'Cache-Control': 'private, no-store' };
const esc = (s) => String(s).replace(/[&<>"']/g, (x) => '&#' + x.charCodeAt(0) + ';');
const html = (a, s, k, z = {}) => {
  a.writeHead(s, { ...KOPF, ...PRIVAT, 'Content-Type': 'text/html; charset=utf-8', ...z });
  a.end(k);
};
const weg = (a, z, o = {}) => {
  a.writeHead(303, { ...KOPF, ...PRIVAT, Location: z, ...o });
  a.end();
};
const json = (a, s, o, z = {}) => {
  a.writeHead(s, { ...KOPF, ...PRIVAT, 'Content-Type': 'application/json; charset=utf-8', ...z });
  a.end(JSON.stringify(o));
};
const nix = (a, s, t = '') => {
  a.writeHead(s, { ...KOPF, 'Content-Type': 'text/plain; charset=utf-8' });
  a.end(t);
};
const datei = (a, f, typ, merken, z = {}) => {
  if (!fs.existsSync(f)) return nix(a, 404);
  a.writeHead(200, { ...KOPF, 'Content-Type': typ, 'Cache-Control': merken, ...z });
  pipeline(fs.createReadStream(f), a, () => {}); // schließt die Datei auch, wenn der Abruf abbricht
};
class ZuGross extends Error {}
async function koerper(q, max, roh) {
  const t = [];
  let n = 0;
  for await (const d of q) {
    if ((n += d.length) > max) throw new ZuGross();
    t.push(d);
  }
  return roh ? Buffer.concat(t) : Buffer.concat(t).toString('utf8');
}
// Bei IPv6 gehört jedem Anschluss ein ganzer Block. Darum zählt der Block (/64), sonst hätte einer unendlich viele Versuche
const ipVon = (q) => {
    const ip = (IPKOPF && String(q.headers[IPKOPF] || '').split(',').pop().trim()) || String(q.socket.remoteAddress);
    if (!ip.includes(':') || ip.includes('.')) return ip;
    const [v, h = ''] = ip.split('::'),
      a = v.split(':').filter(Boolean),
      b = h.split(':').filter(Boolean);
    return [...a, ...(ip.includes('::') ? Array(Math.max(0, 8 - a.length - b.length)).fill('0') : []), ...b].slice(0, 4).join(':');
  },
  schluesselVon = (q) => (/^Bearer (\S{10,80})$/.exec(q.headers.authorization || '') || [])[1] || '';
// Zu viele falsche Schlüssel oder Anmeldungen von einer Adresse: eine Weile Pause
const fehlversuche = { falsch: new Map(), login: new Map() };
setInterval(() => Object.values(fehlversuche).forEach((m) => m.clear()), 6e5).unref();
const zuviel = (m, ip, max) => (m.set(ip, (m.get(ip) || 0) + 1), m.get(ip) > max);

// Bilder und Schriften liegen im Material-Ordner. Fehlt ein Bild, kommt eine einfache Zeichnung aus ersatz.js, fehlt eine Schrift, nimmt der Browser seine
const MATERIALTEIL = {};
for (const [ort, l] of [
  ['bilder', ['bar.webp', 'spiel.webp', 'schacht.webp', 'tor-breit-l.webp', 'tor-breit-r.webp', 'tor-hoch-l.webp', 'tor-hoch-r.webp']],
  ['schrift', ['schmal.woff2', 'rund.woff2']],
])
  for (const n of l) {
    const f = path.join(MATERIAL, ort, n);
    if (fs.existsSync(f)) MATERIALTEIL[n] = [fs.readFileSync(f), TYP[path.extname(n)]];
    else if (ERSATZ.bilder[n]) MATERIALTEIL[n] = [ERSATZ.bilder[n], 'image/svg+xml'];
  }
const CODE = ['dashboard.css', 'szene.css', ...['dashboard', 'kulissen', 'bauen', 'alarm', 'hochkant', 'chatbild', 'szene', 'bruecke', 'tor', 'fahrt', 'pruef', 'links', 'bereich'].map((n) => n + '.js')];
const STATISCH = { ...Object.fromEntries(CODE.map((n) => [n, [fs.readFileSync(path.join(__dirname, n)), TYP[path.extname(n)]]])), ...MATERIALTEIL };
// Auch neue feste Bars sind eine neue Fassung, sonst lädt OBS sie erst beim nächsten Wechsel
const VER = hash(Buffer.concat([...Object.values(STATISCH).map(([b]) => b), Buffer.from([...Object.values(R.FEST), ...Object.values(R.HOCH)].map((k) => k.inhalt).join())])).slice(0, 8);
const SW = fs.readFileSync(path.join(__dirname, 'sw.js'));
const js = (...l) => l.map((f) => `<script src="/a/${f}.js?${VER}"></script>`).join('');
const kopf = (t, css) =>
  `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t}</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ctext y='26' font-size='26'%3E🥔%3C/text%3E%3C/svg%3E"><link rel="stylesheet" href="/a/${css}.css?${VER}"></head>`;
const FUSS = '<p class="fuss"><a href="/sicherheit">Was darf die Regie?</a> <a href="/code">Kompletter Code</a></p><p class="fuss"><a href="https://github.com/TwixPi/toffelregie">Code und Szenenwechsler von TwixPi</a></p>'; // Pflicht laut LICENSE
const karte = (t, x, k = '') =>
  kopf('Toffels Regie', 'dashboard') + `<body class="tuer"><main><h1>${t}</h1><p>${x}</p>${k}${FUSS}</main></body></html>`;
const ANMELDEN = (f = '') =>
  `${f ? `<p class="falsch" role="alert">${f}</p>` : ''}<form method="post" action="/passwort" class="pw"><label for="pw">Toffels Passwort</label><div><input id="pw" name="passwort" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" required maxlength="200"><button>Rein da</button></div></form><p class="oder">oder</p><a class="knopf zwei" href="/anmelden">Mit Twitch anmelden</a>`;
const RAUS = '<form method="post" action="/raus"><button class="leise">Anderes Konto nehmen</button></form>';
const szene = (v, vor) =>
  kopf('Einblendung ' + v, 'szene') +
  `<body data-ansicht="${v}"${vor ? ' data-vorschau="1"' : ''}><div id="b"></div>${vor ? js('chatbild', 'szene') : js('chatbild', 'szene', 'bruecke', 'tor', 'fahrt')}</body></html>`;
// Eine einzelne Szene: beide Ebenen übereinander oder nur eine, damit man etwas dazwischen legen kann
const einzelseite = (id, ebene) =>
  kopf('Szene', 'szene') + `<body data-ansicht="${id.startsWith('hoch-') ? 'hocheinzel' : 'einzel'}" data-szene="${id}" data-ebene="${ebene}"><div id="b"></div>${js('chatbild', 'szene')}</body></html>`;
const OFFEN = require('./offen.js')({ kopf, esc, pfad: __dirname, basis: BASIS, betreiber: BETREIBER, quelle: QUELLE, cloudflare: IPKOPF === 'cf-connecting-ip' });

// Twitch-Anmeldung ohne Zusatzrechte. Der Token dient nur zum Erkennen und wird sofort entwertet
const LOGINZIEL = BASIS + '/login';
async function twitch(code) {
  const o = { signal: AbortSignal.timeout(12000) },
    body = new URLSearchParams({ client_id: CID, client_secret: GEHEIM, code, grant_type: 'authorization_code', redirect_uri: LOGINZIEL });
  const r = await fetch('https://id.twitch.tv/oauth2/token', { ...o, method: 'POST', body });
  if (!r.ok) throw Error('token ' + r.status);
  const k = (await r.json()).access_token,
    v = await fetch('https://id.twitch.tv/oauth2/validate', { ...o, headers: { Authorization: 'OAuth ' + k } });
  if (!v.ok) throw Error('validate ' + v.status);
  const d = await v.json();
  if (d.client_id !== CID) throw Error('fremde App');
  fetch('https://id.twitch.tv/oauth2/revoke', { method: 'POST', body: new URLSearchParams({ client_id: CID, token: k }) }).catch(() => {});
  return d;
}

// ---------- Eigene Adresse für animierte Bars: dort gibt es nur deren Dateien, keine Anmeldung und kein Dashboard.
// „sandbox“ sperrt sie ein: kein Speicher, keine Cookies, keine Fenster. Laden dürfen sie nur ihre eigenen Dateien, nichts aus dem Internet
const BARCSP =
  `sandbox allow-scripts; default-src 'none'; script-src ${BUEHNE} blob: 'unsafe-inline' 'unsafe-eval'; style-src ${BUEHNE} 'unsafe-inline'; ` +
  `img-src ${BUEHNE} data: blob:; media-src ${BUEHNE} data: blob:; font-src ${BUEHNE} data:; connect-src ${BUEHNE} data: blob:; worker-src blob:; form-action 'none'; base-uri 'none'`;
function buehne(q, a, u, such) {
  if (q.method !== 'GET' && q.method !== 'HEAD') return nix(a, 405);
  const m = /^\/ansehen\/([0-9a-f]{24})$/.exec(u);
  // Jeder Bereich hat seinen eigenen Ordner für Bars
  const ordner = m ? m[1] : (/^\/b\/([0-9a-f]{24})\//.exec(u) || [])[1],
    { R } = [...kerne.values()].find((k) => Object.values(k.R.Z.kulissen).some((x) => x.ordner === ordner) && fs.existsSync(path.join(k.daten, 'szenen', ordner))) || HAUPT;
  if (!m) return R.szenen.liefere(q, a, u, such, { ...KOPF, 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': BARCSP });
  const id = Object.keys(R.Z.kulissen).find((k) => R.Z.kulissen[k].ordner === m[1]);
  if (!id) return nix(a, 404, 'Diese Fassung gibt es nicht mehr.');
  return html(
    a,
    200,
    require('./ansehen.js')({ k: R.barvoll(id), v: R.vorgabe(id), t: R.tafel(id), al: R.zone(id), linien: such.get('linien') === '1', esc }),
    {
      'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-src ${BUEHNE}; frame-ancestors 'none'`,
    },
  );
}

// ---------- Die Einblendung in OBS. Die Seite selbst enthält nichts Geheimes, der Schlüssel kommt im Kopf der Anfrage
async function einblendungsweg(q, a, u, such) {
  let m;
  // Fragt nur, ob ein Regie-Link noch gilt. Die Datei auf Toffels PC prüft damit beim Einrichten, was er eingefügt hat
  if (q.method === 'GET' && u === '/o/pruef')
    return html(a, 200, `<!doctype html><meta charset="utf-8"><script src="/a/pruef.js?${VER}"></script>`, { 'Content-Security-Policy': CSP(null) });
  if (q.method === 'GET' && (m = /^\/o\/(bar|spiel|hinten|aufzug|hoch|hochhinten)$/.exec(u)))
    return html(a, 200, szene(m[1]), { 'Content-Security-Policy': CSP(null) });
  if (q.method === 'GET' && (m = /^\/o\/szene\/([a-z0-9-]{2,40})(?:\/(vorne|hinten))?$/.exec(u)))
    return html(a, 200, einzelseite(m[1], m[2] || 'beide'), { 'Content-Security-Policy': CSP(null) });
  if (q.method === 'GET' && u === '/o/strom' && such.get('art') === 'einzel') {
    const id = String(such.get('szene')),
      s = schluesselVon(q),
      k = [...kerne.values()].find((k) => k.R.einzelIds().includes(id) && gleich(s, k.R.einzelSchluessel(id)) && kernGilt(k));
    if (!k) {
      const zu = zuviel(fehlversuche.falsch, ipVon(q), 60);
      return nix(a, zu ? 429 : 401, 'Diesen Link gibt es nicht mehr.');
    }
    const o = { a, id, s, k },
      viele = [...k.einzeln].filter((x) => x.id === id);
    if (viele.length >= 12) viele[0].a.end();
    return strom(q, a, () => (k.einzeln.add(o), anEinzeln(o)), () => k.einzeln.delete(o));
  }
  const [zeig, steuer] = schluesselVon(q).split('.'),
    k = kernMit(zeig);
  if (!k) {
    zuviel(fehlversuche.falsch, ipVon(q), 60);
    return nix(a, fehlversuche.falsch.get(ipVon(q)) > 60 ? 429 : 401, 'Diesen Link gibt es nicht mehr.');
  }
  const darf = !!steuer && gleich(steuer, k.R.Z.steuer);
  if (q.method === 'GET' && u === '/o/gilt') return json(a, darf ? 200 : 401, { gilt: darf });
  if (q.method === 'GET' && u === '/o/strom') {
    const art = such.get('art');
    if (!['bar', 'spiel', 'hinten', 'aufzug', 'hoch', 'hochhinten'].includes(art)) return nix(a, 400);
    const o = { a, art, k };
    // Zu viele Verbindungen: die älteste muss gehen. Mit dem Zeige-Link lässt sich so weder etwas verstopfen noch die steuernde Verbindung verdrängen
    const viele = [...k.obs].filter((x) => x.art === art && !x.darf);
    if (!darf && viele.length >= 12) viele[0].a.end();
    return strom(
      q,
      a,
      () => {
        k.obs.add(o);
        // Eine lebende Verbindung verdrängt niemand. Erst wenn sie weg ist, darf eine andere steuern
        o.darf = darf;
        if (darf && !k.steuert) uebernimm(k, o);
        else sende(a, 'rolle', { steuert: false });
        sende(a, 'chatalt', chat.filter((m) => Date.now() - m.zeit > VERZUG).slice(-60));
        anAlle();
      },
      () => {
        k.obs.delete(o);
        if (o === k.steuert) {
          k.steuert = null;
          k.R.obsWeg();
          uebernimm(k, [...k.obs].find((x) => x.darf) || null);
        }
        anAlle();
      },
    );
  }
  if (q.method === 'POST' && u === '/o/melden') {
    if (!darf || !k.steuert) return nix(a, 403);
    let d;
    try {
      d = JSON.parse(await koerper(q, 30000));
    } catch (e) {
      return nix(a, e instanceof ZuGross ? 413 : 400);
    }
    // Melden darf nur die eine Verbindung, die gerade steuert
    if (!d || !k.steuert || !gleich(d.marke, k.steuert.marke)) return nix(a, 409);
    if (k.R.gemeldet(d)) anAlle(); // ein bloßes Lebenszeichen muss niemand erfahren
    a.writeHead(204, KOPF);
    return a.end();
  }
  return nix(a, 404);
}

// ---------- Befehle, Hochladen, Abmelden. Nur von unserer eigenen Seite aus
// Wichtig: Das Empfangen kann dauern. Wer währenddessen gesperrt wird oder dessen Passwort sich ändert, darf danach nichts mehr. Darum immer erst
// ganz empfangen und dann mit wer(q) frisch nachsehen, wer da fragt
let laedtHoch = false;
// Befehle gehen in den Bereich, den das Dashboard gerade zeigt. Fehlt der eigene, lieber gar nichts tun, als versehentlich den des Streamers zu ändern
const bereich = (obs, p) => {
  if (obs !== 'mein') return HAUPT;
  const k = meinKern(p);
  if (!k) throw 'Deinen eigenen Bereich gibt es nicht (mehr). Lade die Seite neu.';
  return k;
};
// Diese Befehle gibt es nur einmal, egal welcher Bereich gerade offen ist
const EINMAL = ['zugriff', 'ueberall', 'deckweg', 'pwaus', 'kicode', 'api', 'meinobs', 'neuelinks'];
async function posten(q, a, u, such, ich) {
  if (q.headers.origin !== BASIS) return nix(a, 403);
  if (u === '/passwort') {
    const ip = ipVon(q),
      falsch = (st, f) => html(a, st, karte('Toffels Regie', 'Hier steuern Toffel und sein Team die Einblendungen im Stream.', ANMELDEN(f))),
      p = (new URLSearchParams(await koerper(q, 2000)).get('passwort') || '').trim();
    if (pwzahl(ip) >= 8 || pwzahl('*') >= 600 || pwlaeuft >= 4) return falsch(429, 'Zu viele Versuche. Probier es in einer Viertelstunde noch mal.');
    for (const k of [ip, '*']) pwFehlversuch(k);
    pwlaeuft++;
    const marke = pwMarke();
    let ok = false;
    try {
      ok = await passwortOk(p);
    } finally {
      pwlaeuft--;
    }
    if (pwLesen()?.aus) return falsch(401, 'Die Anmeldung mit Passwort ist abgeschaltet. Nimm „Mit Twitch anmelden“.');
    if (!ok || marke !== pwMarke())
      return falsch(401, 'Das war’s nicht. Schau noch mal genau hin. Vergessen? Melde dich mit Twitch an und setz unter „Zugriff“ ein neues.');
    pwfehl.delete(ip);
    Z.leute[BESITZER].zuletzt = Date.now();
    notiere(Z.leute[BESITZER].name + ' (mit Passwort)', 'Angemeldet');
    const k = sitzung(BESITZER, pwMarke());
    anAlle();
    return weg(a, '/', { 'Set-Cookie': k });
  }
  if (u === '/raus') {
    if (ich) delete Z.sitzungen[ich.h];
    anAlle();
    return weg(a, '/', { 'Set-Cookie': setzeCookie(KEKS, '', 0) });
  }
  if (!darfRein(ich)) return json(a, 403, { fehler: 'Kein Zugriff.' });
  if (u === '/passwort-neu') {
    const p = (new URLSearchParams(await koerper(q, 2000)).get('passwort') || '').trim();
    if (!darfRein((ich = wer(q))) || ich.id !== BESITZER) return json(a, 403, { fehler: 'Das darf nur Toffel.' });
    if (p.length < 10 || p.length > 200) return json(a, 400, { fehler: 'Nimm mindestens 10 Zeichen.' });
    const salz = zufall(12),
      h = await new Promise((g, f) => c.scrypt(p, salz, 32, (e, h) => (e ? f(e) : g(h.toString('hex')))));
    if (!(ich = wer(q))) return json(a, 403, { fehler: 'Kein Zugriff.' });
    pwSetzen({ salz, hash: h, selbst: true });
    notiere(ich.imProtokoll, 'Neues Passwort gesetzt');
    // Dieses Gerät bleibt angemeldet, alles andere mit dem alten Passwort fliegt raus
    if (Z.sitzungen[ich.h].pw) Z.sitzungen[ich.h].pw = pwMarke();
    anAlle();
    return json(a, 200, { ok: true });
  }
  if (u === '/deck/plugin') {
    if (!istChef(ich)) return nix(a, 403, 'Das dürfen nur Chefs.');
    const k = 'deck_' + zufall(24);
    // Höchstens drei unbenutzte und acht insgesamt je Person, nie auf Kosten von jemand anderem
    // Verdrängt werden zuerst Schlüssel, mit denen sich nie ein Plugin gemeldet hat. Ein eingerichtetes Stream Deck fliegt durch mehrfaches Klicken nicht raus
    const meine = Z.decks.filter((d) => d.uid === ich.id),
      nie = meine.filter((d) => d.zuletzt === 0),
      still = meine.filter((d) => d.zuletzt !== 0 && ![...decks.values()].includes(d.hash)).sort((x, y) => (x.zuletzt || x.seit) - (y.zuletzt || y.seit)),
      weg = nie.length >= 3 ? nie[0] : meine.length >= 8 ? still[0] || nie[0] || meine[0] : null;
    if (weg) Z.decks = Z.decks.filter((d) => d !== weg);
    Z.decks.push({ hash: hash(k), uid: ich.id, name: ich.name, seit: Date.now(), zuletzt: 0, ...(ich.pw ? { pw: ich.pw } : {}) });
    const b = DECK.paket(BASIS, k, ++Z.decknr, path.join(MATERIAL, 'deck'));
    notiere(ich.imProtokoll, 'Stream-Deck-Plugin heruntergeladen');
    anAlle();
    a.writeHead(200, {
      ...KOPF,
      ...PRIVAT,
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="Toffels-Regie.streamDeckPlugin"',
      'Content-Length': b.length,
    });
    return a.end(b);
  }
  if (u === '/szene') {
    if (!istChef(ich)) return json(a, 403, { fehler: 'Das dürfen nur Chefs.' });
    // Immer nur einer: Mehrere große Dateien gleichzeitig wären zu viel für den Server
    if (laedtHoch) return json(a, 409, { fehler: 'Gerade lädt schon jemand etwas hoch. Probier es gleich noch mal.' }, { Connection: 'close' });
    laedtHoch = true;
    q.on('close', () => (laedtHoch = false));
    let b;
    try {
      b = await koerper(q, 80 * 1048576, true);
    } catch (e) {
      if (!(e instanceof ZuGross)) throw e;
      return json(a, 413, { fehler: 'Die Datei ist zu groß, höchstens 80 MB.' }, { Connection: 'close' });
    }
    if (!istChef((ich = wer(q)))) return json(a, 403, { fehler: 'Das dürfen nur Chefs.' });
    try {
      const { R } = bereich(such.get('obs'), ich),
        { notiere } = R,
        d = String(such.get('datei') || 'szene'),
        teile = [[d, b]];
      let id = such.get('bar');
      if (id) {
        if (!R.eigen(id)) throw 'Diese Bar gibt es nicht.';
        R.barTausch(id, teile);
        notiere(ich.imProtokoll, 'Szene ausgetauscht: ' + R.eigen(id).name);
      } else {
        id = R.barNeu(teile, {}, 'hand');
        const k = R.eigen(id);
        if (k.name === 'Neue Bar') k.name = text(d.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '), 40) || 'Neue Bar';
        notiere(ich.imProtokoll, 'Bar angelegt: ' + k.name);
      }
      anAlle();
      return json(a, 200, { ok: true, id });
    } catch (e) {
      if (typeof e !== 'string') console.error('Szene:', e.message);
      return json(a, 400, { fehler: typeof e === 'string' ? e : 'Das hat nicht geklappt.' });
    }
  }
  if (u === '/tun') {
    let d;
    try {
      d = JSON.parse(await koerper(q, 4000));
      if (!d || typeof d !== 'object') throw 0;
    } catch (e) {
      return json(a, e instanceof ZuGross ? 413 : 400, { fehler: 'Das habe ich nicht verstanden.' });
    }
    if (!darfRein((ich = wer(q)))) return json(a, 403, { fehler: 'Kein Zugriff.' });
    // Kennungen sind immer Text. Listen oder Objekte würden an Vergleichen wie „ist das Toffel?“ vorbeirutschen
    for (const n of ['was', 'id', 'tat', 'ansicht', 'teil', 'ort', 'ordner', 'obs'])
      if (n in d && typeof d[n] !== 'string') return json(a, 400, { fehler: 'Das habe ich nicht verstanden.' });
    const p = { ...ich, chef: istChef(ich) };
    let k;
    try {
      k = bereich(d.obs, p);
    } catch (e) {
      return json(a, 409, { fehler: String(e) });
    }
    const wo = EINMAL.includes(d.was) ? TUN : k.R.TUN,
      w = Object.hasOwn(wo, d.was) && wo[d.was],
      eigeneLinks = d.was === 'neuelinks' && k.uid === p.id;
    if (!w) return json(a, 400, { fehler: 'Das kenne ich nicht.' });
    if (w.besitzer && !eigeneLinks && p.id !== BESITZER) return json(a, 403, { fehler: 'Das darf nur Toffel.' });
    if (w.chef && !p.chef) return json(a, 403, { fehler: 'Das dürfen nur Chefs.' });
    try {
      const n = w.f(d, p, k);
      (EINMAL.includes(d.was) ? R : k.R).notiere(ich.imProtokoll, (n.sagt || n) + (eigeneLinks ? ' (eigener Bereich)' : ''));
      anAlle();
      return json(a, 200, n.antwort || { ok: true });
    } catch (e) {
      if (e instanceof Error) console.error('Befehl:', d.was, e);
      return json(a, 400, { fehler: typeof e === 'string' ? e : 'Das geht so nicht.' });
    }
  }
  return nix(a, 404);
}

// ---------- Anmelden mit Twitch
async function login(q, a, such) {
  const s = cookie(q, STARTKEKS),
    nochmal = '<a class="knopf" href="/anmelden">Nochmal mit Twitch anmelden</a>';
  if (!s || !such.get('state') || !gleich(s, such.get('state')) || !such.get('code'))
    return html(a, 400, karte('Das hat nicht geklappt', 'Die Anmeldung wurde abgebrochen oder ist zu alt.', nochmal), {
      'Set-Cookie': setzeCookie(STARTKEKS, '', 0),
    });
  let d;
  try {
    d = await twitch(such.get('code'));
  } catch (e) {
    console.error('Anmeldung:', e.message);
    return html(a, 502, karte('Twitch will gerade nicht', 'Die Anmeldung hat nicht geklappt. Probier es gleich nochmal.', nochmal));
  }
  const k = anmelden(d.user_id, d.login);
  if (!k) return html(a, 503, karte('Gerade zu voll', 'Es warten schon zu viele auf Freigabe.'));
  return html(a, 200, `<!doctype html><meta http-equiv="refresh" content="0;url=/"><a href="/">Weiter</a>`, {
    'Set-Cookie': [k, setzeCookie(STARTKEKS, '', 0)],
  });
}

// ---------- Alle Wege
async function antworte(q, a) {
  let U;
  try {
    U = new URL(q.url, 'http://x');
  } catch {
    return nix(a, 400);
  }
  const u = U.pathname,
    such = U.searchParams,
    lesen = q.method === 'GET' || q.method === 'HEAD';
  let m;
  if (lesen && u === '/gesund') return nix(a, 200, 'ok');
  if (String(q.headers.host) === new URL(BUEHNE).host) return buehne(q, a, u, such);
  if (u.startsWith('/o/')) return einblendungsweg(q, a, u, such);
  if (u.startsWith('/deck/') && u !== '/deck/plugin') {
    const d = deckOk(schluesselVon(q));
    if (d) return deck(q, a, u, d);
    return json(a, zuviel(fehlversuche.falsch, ipVon(q), 60) ? 429 : 401, {}, { 'WWW-Authenticate': 'Bearer' });
  }
  if (u === '/ki' || u.startsWith('/ki/')) {
    const text = (typ, t) => {
      a.writeHead(200, { ...KOPF, 'Content-Type': typ + '; charset=utf-8', 'Cache-Control': 'no-store' });
      a.end(q.method === 'HEAD' ? '' : t);
    };
    if (lesen && u === '/ki') return text('text/markdown', KIZUGANG.ERKLAERUNG);
    if (lesen && u === '/ki/regie.ps1') return text('text/plain', KIZUGANG.SKRIPT);
    if (q.method === 'POST' && u === '/ki/code') {
      if (zuviel(fehlversuche.falsch, ipVon(q), 60)) return json(a, 429, {});
      let d;
      try {
        d = JSON.parse(await koerper(q, 500));
      } catch {}
      const r = d && typeof d.code === 'string' ? KIZUGANG.einloesen(d.code) : null;
      return r ? json(a, 200, r) : json(a, 401, { fehler: 'Dieser Code gilt nicht (mehr).' });
    }
    if (lesen && u === '/ki/lage') {
      const [zeig, steuer] = schluesselVon(q).split('.');
      if (!gleich(zeig, Z.schluessel) || !steuer || !gleich(steuer, Z.steuer)) return json(a, zuviel(fehlversuche.falsch, ipVon(q), 60) ? 429 : 401, { ok: false, text: 'Die Verbindung gilt nicht mehr. Hol dir einen neuen Einmal-Code.' });
      return json(a, 200, KIZUGANG.lage());
    }
    return nix(a, 404);
  }
  if (u.startsWith('/api/') || u === '/mcp') {
    const ok = apiOk(schluesselVon(q));
    if (!ok && u !== '/api/anleitung' && zuviel(fehlversuche.falsch, ipVon(q), 60)) return json(a, 429, {});
    if (ok && q.method !== 'GET') {
      if (laedtHoch) return json(a, 409, { fehler: 'Gerade lädt schon jemand etwas hoch. Probier es gleich noch mal.' }, { Connection: 'close' });
      laedtHoch = true;
      q.on('close', () => (laedtHoch = false));
    }
    if (u !== '/mcp') return KI.api(q, a, u, such, ok);
    return ok ? KI.mcp(q, a) : json(a, 401, {}, { 'WWW-Authenticate': 'Bearer' });
  }
  if (lesen) {
    // Für alle lesbar: was die Regie darf, und der Code, der hier wirklich läuft
    if (OFFEN.passt(u)) return OFFEN.zeig(a, u, KOPF);
    if (u === '/sw.js') {
      a.writeHead(200, {
        ...KOPF,
        'Content-Type': TYP['.js'],
        'Cache-Control': 'no-cache',
        'Service-Worker-Allowed': '/o/',
        'Content-Security-Policy': "default-src 'none'; connect-src 'self'",
      });
      return a.end(SW);
    }
    if ((m = /^\/a\/([\w.-]+)$/.exec(u)) && Object.hasOwn(STATISCH, m[1])) {
      const code = /\.(js|css)$/.test(m[1]);
      // Beim Neustart antworten alter und neuer Server kurz nebeneinander. Merken darf sich Cloudflare Code nur, wenn er wirklich zur gefragten Fassung gehört
      a.writeHead(200, {
        ...KOPF,
        'Content-Type': STATISCH[m[1]][1],
        'Cache-Control': !code || U.search === '?' + VER ? 'public, max-age=86400' : 'no-store',
      });
      const inhalt = STATISCH[m[1]][0];
      return a.end(m[1].endsWith('.js') ? inhalt + `\n;(window.FASSUNGEN=window.FASSUNGEN||[]).push('${VER}');` : inhalt);
    }
    const festeBar =
      (m = /^\/kulisse\/([a-z0-9]+)((?:-1440p)?-(?:vorne|hinten)\.html)$/.exec(u)) && Object.values(R.FEST).some((k) => k.datei === m[1])
        ? [m[1] + m[2]]
        : (m = /^\/kulisse\/hoch\/([a-z-]{2,30})-(vorne|hinten)\.html$/.exec(u)) && Object.hasOwn(R.HOCH, m[1])
          ? ['hoch', `${m[1]}-${m[2]}.html`]
          : null;
    if (festeBar)
      return datei(a, path.join(MATERIAL, 'bars', ...festeBar), 'text/html; charset=utf-8', 'public, max-age=3600', {
        'Content-Security-Policy':
          "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'",
      });
    if (LOKAL && u === '/testlogin') return weg(a, '/', { 'Set-Cookie': anmelden(such.get('id'), such.get('name')) });
    if (u === '/anmelden') {
      if (zuviel(fehlversuche.login, ipVon(q), 20))
        return html(a, 429, karte('Kurz durchatmen', 'Zu viele Versuche. Probier es in ein paar Minuten nochmal.'));
      if (!CID || !GEHEIM) return html(a, 503, karte('Noch nicht so weit', 'Die Anmeldung mit Twitch wird gerade eingerichtet.'));
      const s = zufall(24),
        z = new URLSearchParams({ client_id: CID, redirect_uri: LOGINZIEL, response_type: 'code', scope: '', state: s });
      return weg(a, 'https://id.twitch.tv/oauth2/authorize?' + z, { 'Set-Cookie': setzeCookie(STARTKEKS, s, 600) });
    }
    if (u === '/login') return login(q, a, such);
  }
  const ich = wer(q);
  if (q.method === 'POST') return posten(q, a, u, such, ich);
  if (!lesen) return nix(a, 405);
  if (u === '/strom') {
    if (!darfRein(ich)) return nix(a, 403);
    const d = { a, uid: ich.id, h: ich.h, mein: such.get('obs') === 'mein' },
      meine = [...dash].filter((x) => x.uid === ich.id);
    if (meine.length >= 10) meine[0].a.end();
    return strom(
      q,
      a,
      () => {
        dash.add(d);
        anAlle();
        sende(a, 'chatalt', chat.slice(-60));
      },
      () => {
        dash.delete(d);
        anAlle();
      },
    );
  }
  if ((m = /^\/vorschau\/(bar|spiel)$/.exec(u)) && darfRein(ich))
    return html(a, 200, szene(m[1], true), { 'Content-Security-Policy': CSP("'self'") });
  if (u !== '/') return weg(a, '/');
  if (!ich)
    return html(
      a,
      200,
      karte('Toffels Regie', 'Hier steuern Toffel und sein Team die Einblendungen im Stream. Rein kommt nur, wen Toffel freigibt.', ANMELDEN()),
    );
  if (ich.stand === 'gesperrt') return html(a, 403, karte('Kein Zugriff', `Für ${esc(ich.name)} ist die Regie gesperrt.`, RAUS));
  if (ich.stand !== 'erlaubt')
    return html(
      a,
      200,
      karte('Anfrage ist raus', `Du bist als ${esc(ich.name)} angemeldet. Toffel muss dich noch freigeben, danach lädt die Seite von allein.`, RAUS),
      { Refresh: '8' },
    );
  return html(
    a,
    200,
    kopf('Toffels Regie', 'dashboard') + `<body><div id="app"></div>${js('chatbild', 'dashboard', 'kulissen', 'bauen', 'alarm', 'hochkant', 'links', 'bereich')}</body></html>`,
    { 'Content-Security-Policy': CSP("'none'", ' https://player.twitch.tv') },
  );
}
const server = http
  .createServer((q, a) => {
    antworte(q, a).catch((e) => {
      if (e instanceof ZuGross) return nix(a, 413);
      console.error('Fehler:', q.method, e.message);
      if (!a.headersSent) a.writeHead(500);
      a.end();
    });
  })
  .listen(PORT, LOKAL ? '127.0.0.1' : undefined, () => console.log('bereit', PORT));
server.requestTimeout = 180000; // ein Hochladen, das länger braucht, hängt
module.exports = { server, irc, chat, stand: () => Z, R };
