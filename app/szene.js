// Einblendungen für OBS. Bekommt alles vom Server; in der Dashboard-Vorschau vom umgebenden Fenster.
const A = document.body.dataset.ansicht, // bar, spiel, hinten, aufzug, hoch, hochhinten oder (Link für eine einzelne Szene) einzel, hocheinzel
  VOR = !!document.body.dataset.vorschau,
  BAR = A === 'bar',
  EINZEL = A.endsWith('einzel'),
  B = document.getElementById('b');
const el = (t, c, p, x) => {
    const e = document.createElement(t);
    if (c) e.className = c;
    if (x != null) e.textContent = x;
    (p || B).append(e);
    return e;
  },
  warte = (ms) => new Promise((r) => setTimeout(r, ms)),
  klemm = (v) => Math.max(0, Math.min(1, v)),
  weich = (v) => 1 - Math.pow(1 - klemm(v), 3);
let S = 1,
  Z = null,
  versatz = 0,
  aktiv = true,
  fassung = '';
const T = {};
let halte = '';
const HINTEN = A === 'hinten',
  HOCHK = A.startsWith('hoch'), // Hochkant (Beta): 1080 x 1920, ohne Chat, Timer und Aufzug
  kasten = el('div', 'stueck');
function passe() {
  S = (HOCHK ? innerWidth / 1080 : Math.min(innerWidth / 1920, innerHeight / 1080)) || 1;
  B.style.transform = `scale(${S})`;
}
addEventListener('resize', passe);
passe();
// Sieht man die Quelle gerade? OBS sagt es der Seite, oder die Datei auf Toffels PC, in der sie eingebettet ist
addEventListener('obsSourceActiveChanged', (e) => (aktiv = e.detail.active));
addEventListener('message', (e) => {
  if (!VOR && e.source === parent && parent !== window && e.data && typeof e.data.aktiv === 'boolean') aktiv = e.data.aktiv;
});
for (const n of ['chat', 'timer']) T[n] = el('div', 't ' + n + ' weg');
const tz = el('div', 'zahl f1', T.timer),
  tt = el('div', 'titel eine f2', T.timer);
// ---------- Chat. Läuft immer mit, auch wenn OBS die Quelle gerade nicht zeigt: Dann kommt alles sofort und ohne Bewegung an seinen Platz.
// Sieht man ihn, gleitet jede Nachricht von unten herein und blendet dabei auf. Bei einer Flut läuft er zügig durch, statt zu springen
const cl = el('div', 'lauf', T.chat);
let cq = [], // wartet noch: {m, d, fertig}
  cr = 0, // so viele Pixel stehen unten noch über
  ct = 0, // letztes gezeichnetes Bild
  cb = 0; // läuft die Bewegung?
const CTEMPO = 1500; // höchstens so viele Pixel je Sekunde
function chatBau(m) {
  const d = document.createElement('div');
  d.className = 'z';
  d.dataset.id = m.id;
  chatKopf(d, m);
  d.append(': ');
  chatInhalt(d, m);
  return d;
}
// Was oben aus dem Kasten gelaufen ist, kommt weg
function chatKuerze() {
  const n = () => cl.children.length;
  while (n() > 150 || (n() > 18 && cl.offsetHeight - cr - cl.firstChild.offsetHeight > T.chat.clientHeight)) cl.firstChild.remove();
}
// Alles Wartende sofort hinstellen, ohne Bewegung. Von Hunderten passen ohnehin nur die letzten ins Bild
function chatSofort() {
  for (const { d } of cq.slice(-60)) cl.append(d);
  cq = [];
  cr = 0;
  cl.style.transform = '';
  for (const e of cl.children) e.style.opacity = '';
  chatKuerze();
}
function chatRein(m) {
  const x = { m, d: chatBau(m), fertig: false },
    b = [...x.d.querySelectorAll('img')].filter((i) => !i.complete);
  cq.push(x);
  if (cq.length > 1000) cq.splice(0, cq.length - 1000);
  // Steht die Seite (OBS zeichnet sie nicht) oder ist der Chat aus, wird nichts aufgestaut
  if (document.hidden || !sichtbar.chat) {
    cb = 0;
    return chatSofort();
  }
  if (cb && performance.now() - ct > 1000) return chatSofort(); // cb bleibt stehen: Das nächste Bild merkt, dass es eine Pause gab
  // Erst zeigen, wenn die Emotes da sind, sonst springt die Zeile um. Höchstens 1,5 s warten
  if (!b.length) x.fertig = true;
  else {
    let n = b.length;
    for (const i of b) i.onload = i.onerror = () => --n || (x.fertig = true);
    setTimeout(() => (x.fertig = true), 1500);
  }
  if (!cb) {
    const id = (cb = Math.random());
    ct = performance.now();
    requestAnimationFrame(() => chatBild(id));
  }
}
function chatBild(id) {
  if (!cb || id !== cb) return;
  const t = performance.now(),
    dt = (t - ct) / 1000;
  ct = t;
  if (dt > 1) {
    cb = 0;
    return chatSofort(); // die Quelle war weg: nichts nachholen
  }
  const H = T.chat.clientHeight || 1;
  while (cq.length && cq[0].fertig && cr < H) {
    const d = cq.shift().d;
    d.style.opacity = 0;
    cl.append(d);
    cr += d.offsetHeight;
  }
  if (cr > 0) {
    const l = cl.lastChild,
      ueber = l ? l.offsetHeight - H + 30 : 0;
    // Passt eine lange Nachricht nicht ganz hinein, läuft ihr Rest zum Mitlesen langsam durch, solange niemand wartet
    const tempo = !cq.length && ueber > 0 && cr <= ueber ? 60 : Math.max(50, Math.min(CTEMPO, (cr + cq.length * 30) * 6));
    cr = Math.max(0, cr - tempo * Math.min(dt, 0.1));
    cl.style.transform = cr ? `translateY(${cr}px)` : '';
    let unten = cr; // so weit liegt die Unterkante dieser Nachricht unter dem Kasten
    for (let e = cl.lastChild; e; e = e.previousSibling) {
      const h = e.offsetHeight,
        o = klemm((h - unten) / Math.min(h, 44));
      e.style.opacity = o < 1 ? o : '';
      unten -= h;
      if (unten <= 0) {
        for (let v = e.previousSibling; v && v.style.opacity; v = v.previousSibling) v.style.opacity = '';
        break;
      }
    }
    chatKuerze();
  }
  if (cr > 0 || cq.length) requestAnimationFrame(() => chatBild(id));
  else cb = 0;
}
function chatWeg(id) {
  cq = cq.filter((x) => x.m.id !== id);
  let unten = cr;
  for (const e of [...cl.children].reverse()) {
    const h = e.offsetHeight;
    if (e.dataset.id === id) {
      if (unten > 0) cr = Math.max(0, cr - Math.min(h, unten));
      e.remove();
      cl.style.transform = cr ? `translateY(${cr}px)` : '';
    }
    unten -= h;
  }
}
// Nach einer kurzen Unterbrechung nur ergänzen, was fehlt. Was der Server nicht mehr kennt, wurde vielleicht gelöscht und geht
function chatAlt(l) {
  const kennt = new Set(l.map((m) => m.id)),
    da = [...cl.children].map((e) => e.dataset.id).concat(cq.map((x) => x.m.id));
  for (const id of da) if (!kennt.has(id)) chatWeg(id);
  const letzte = l.map((m) => m.id).lastIndexOf(da.filter((id) => kennt.has(id)).pop());
  l.slice(letzte + 1).forEach(chatRein);
  if (letzte < 0) {
    cb = 0;
    chatSofort();
  }
}
function chatLeer() {
  cq = [];
  cr = cb = 0;
  cl.replaceChildren();
  cl.style.transform = '';
}
// Kommt die Quelle ins Bild zurück, steht der Chat schon richtig und blendet weich auf
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cb = 0;
    chatSofort();
    cl.style.opacity = 0;
  } else bewege(400, (u) => (cl.style.opacity = u < 1 ? u : ''));
});
// Bewegungen laufen Bild für Bild über performance.now(): War die Quelle in OBS kurz ausgeblendet, geht es danach an der richtigen Stelle weiter.
const bewege = (ms, f) =>
  new Promise((fertig) => {
    const t0 = performance.now();
    const s = () => {
      const u = Math.min(1, (performance.now() - t0) / ms);
      f(u);
      u < 1 ? requestAnimationFrame(s) : fertig();
    };
    s();
  });
const sichtbar = {};
function zeige(n, an) {
  if (sichtbar[n] === an) return;
  sichtbar[n] = an;
  const e = T[n],
    von = +e.style.opacity || 0;
  e.classList.remove('weg');
  bewege(300, (u) => {
    if (sichtbar[n] !== an) return;
    e.style.opacity = von + ((an ? 1 : 0) - von) * u;
    if (u === 1 && !an) e.classList.add('weg');
  });
}
function setze(n, e) {
  const s = T[n].style;
  if (n === 'chat') {
    s.width = e.b + 'px';
    s.height = e.h + 'px';
    s.fontSize = (22 * e.g) / 100 + 'px';
    s.transform = `translate(${e.x}px,${e.y}px)`;
  } else s.transform = `translate(${e.x}px,${e.y}px) scale(${e.g / 100})`;
}
const kleide = (e, d, x = '') => {
  e.className = x + ` platz s-${d.schrift} l-${d.look}`;
  e.style.setProperty('--f', d.farbe);
  e.style.setProperty('--a', d.akzent);
};
// ---------- Bars: vorne (über dem Avatar) in der Bar-Quelle, hinten in der zweiten Quelle. Wechsel mit Überblendung.
let kzeichen = null,
  kn = null;
const pfad = (l) => 'M' + l.map((p) => p[0] + ' ' + p[1]).join('L') + 'Z';
// hinten ein paar Pixel größer als das Loch, sonst sieht man am Rand eine Naht
// Hinten rundum ein paar Pixel größer (Strich um die Form). „Vom Mittelpunkt weg“ reicht nicht: Bei Einbuchtungen wie um Krug und Lampe klaffte ein Spalt
// In OBS ohne halbdurchsichtige Randpixel schneiden, OBS macht daraus sonst eine dunkle Linie. Erst laden, dann tauschen, sonst blitzt es
function hart(n, d, rand = 0) {
  if (n.schnitt === d) return;
  n.schnitt = d;
  const u =
      'data:image/svg+xml,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><path shape-rendering="crispEdges" fill-rule="evenodd" d="${d}"${rand ? ` stroke="#000" stroke-width="${2 * rand}" stroke-linejoin="round"` : ''}/></svg>`,
      ),
    i = new Image();
  i.onload = () => {
    if (n.schnitt === d) {
      n.style.clipPath = '';
      n.style.webkitMask = `url("${u}") 0 0/1920px 1080px no-repeat`;
    }
  };
  i.src = u;
}
// Löcher schneiden: vorne fehlen Bildschirm und Thekenfenster, hinten ist nur das Fenster zu sehen (kann also nichts verdecken)
function schneide(n, k, hinten) {
  if (!n || !k || k.datei) return;
  const s = k.bildschirm,
    f = k.fenster || [],
    w = k.umriss || (f.length ? pfad(f) : '');
  if (!VOR && !hinten) return hart(n, `M0 0H1920V1080H0Z${s ? `M${s.x} ${s.y}h${s.b}v${s.h}h${-s.b}Z${k.davor || ''}` : ''}${w}`);
  if (hinten) {
    if (!w) {
      n.schnitt = '';
      n.style.clipPath = 'inset(100%)';
    } else {
      if (!n.schnitt) n.style.clipPath = 'inset(100%)';
      hart(n, w, 7);
    }
    return;
  }
  n.style.clipPath = `path(evenodd,"M0 0H1920V1080H0Z${s ? `M${s.x} ${s.y}h${s.b}v${s.h}h${-s.b}Z${k.davor || ''}` : ''}${w}")`;
}
function ebene(k, hinten, eltern) {
  const n = el('div', 'stueck ebene', eltern),
    f = document.createElement('iframe');
  f.className = 'kulisse';
  n.append(f);
  if (HOCHK) {
    f.setAttribute('sandbox', 'allow-scripts');
    f.style.width = '1080px';
    f.style.height = '1920px';
    f.src = `/kulisse/hoch/${k.key}-${hinten || A === 'hochhinten' ? 'hinten' : 'vorne'}.html?v=${k.inhalt}`;
  } else if (k.datei) {
    const gr = !VOR && innerWidth > 1921,
      w = gr ? 2560 : 1920;
    f.setAttribute('sandbox', 'allow-scripts');
    f.style.width = w + 'px';
    f.style.height = (w * 9) / 16 + 'px';
    f.style.transform = `scale(${1920 / w})`;
    if (hinten) n.style.clipPath = 'polygon(0 220px,512px 220px,512px 660px,0 660px)';
    f.src = `/kulisse/${k.datei}${gr ? '-1440p' : ''}-${hinten ? 'hinten' : 'vorne'}.html?v=${k.inhalt}`;
  } else {
    f.setAttribute('sandbox', 'allow-scripts');
    f.allow = 'autoplay';
    f.style.width = '1920px';
    f.style.height = '1080px';
    schneide(n, k, hinten);
    f.src = k.url + '?seit=' + (k.seit || '') + '&ebene=' + (hinten ? 'hinten' : 'vorne') + (hinten || VOR ? '&stumm=1' : '');
  }
  return [n, f];
}
const zeichen = (k) => (k ? k.id + (k.ordner || '') : '');
function bar(k) {
  const z = zeichen(k);
  if (z === kzeichen) {
    schneide(kn, k, HINTEN);
    if (VOR) dazwischen(k, true);
    return;
  }
  kzeichen = z;
  if (VOR) dazwischen(k);
  const alt = [...kasten.children];
  if (!k) {
    kn = null;
    return auf(null, alt);
  }
  const [n, f] = ebene(k, HINTEN, kasten);
  kn = n;
  n.style.opacity = 0;
  f.onload = () => auf(n, alt);
  setTimeout(() => auf(n, alt), 6000);
}
// In der Vorschau zusätzlich die hintere Ebene und ein schraffiertes Feld für Toffels Avatar dazwischen, damit man sieht, wie es zusammen wirkt
let dk = null;
function dazwischen(k, nurlage) {
  let d = document.getElementById('dahinter');
  if (!nurlage) {
    if (d) d.remove();
    dk = null;
    if (!k) return;
    d = document.createElement('div');
    d.id = 'dahinter';
    d.className = 'stueck';
    B.prepend(d);
    dk = ebene(k, true, d)[0];
    d.kart = el('div', 'avatarfeld', d);
    el('span', '', d.kart, 'Das hier ist Toffels Avatar');
  }
  if (!d || !k) return;
  schneide(dk, k, true);
  kartRand = k.rand || null;
  kartStell(d.kart, (Z.boxen && Z.boxen[k.id] && Z.boxen[k.id].avatar) || { x: 158, y: 330, b: 200 });
}
// Vom Avatar selbst gibt es hier nie ein Bild, nur die Zahlen, wo er steht
let kartRand = null;
function kartStell(e, b) {
  const { m, r } = (Z.avatarmass && Z.avatarmass.m && Z.avatarmass) || { m: [0, 0, 1, 1], r: 1.6 },
    x = b.x + m[0] * b.b,
    y = b.y + m[1] * r * b.b,
    w = m[2] * b.b,
    g = kartRand;
  e.style.width = w + 'px';
  e.style.height = m[3] * r * b.b + 'px';
  e.style.fontSize = Math.min(24, w / 5.4) + 'px'; // „Avatar“ muss auch in ein schmales Feld passen
  e.style.transform = `translate(${x}px,${y}px)`;
  e.style.clipPath = g ? `inset(0 ${g.r ? Math.max(0, x + w - g.r) : 0}px 0 ${g.l ? Math.max(0, g.l - x) : 0}px)` : '';
}
function auf(n, alt) {
  if (n && n.dataset.auf) return;
  if (n) n.dataset.auf = 1;
  bewege(500, (u) => {
    if (n) n.style.opacity = u;
    if (u === 1) {
      alt.forEach((e) => e.remove());
      if (window.barSteht) setTimeout(() => window.barSteht && window.barSteht(), 120);
    }
  });
}
// Was sich an der Bar ändert, tauscht erst der Aufzug (fahrt.js). Alles andere gilt sofort
function stand(s) {
  versatz = s.jetzt - Date.now();
  if (EINZEL) return einzelStand(s);
  if (VOR) return anwenden(s);
  if (!fassung && gemischt(s.fassung)) return;
  if (fassung && s.fassung !== fassung) return neueFassung(s);
  fassung = s.fassung;
  merkeStand(s);
  if (A === 'aufzug' && window.brueckeHoch) window.brueckeHoch(s);
  if (A === 'aufzug' && window.brueckeKamera) window.brueckeKamera(s.kamera);
  if (A === 'spiel') return anwenden(s);
  if (HOCHK) {
    if (!Z || zeichen(s.hochbar) === kzeichen) {
      if (bereit) {
        if (bereit.n) bereit.n.remove();
        bereit = null;
      }
      anwenden(s);
    } else vorbereiten(s);
    if (A === 'hoch') hochStand(s);
    return;
  }
  const z = zeichen(s.kulisse);
  if (A !== 'aufzug') {
    if (!Z || z === kzeichen) {
      if (bereit) {
        if (bereit.n) bereit.n.remove();
        bereit = null;
      }
      anwenden(s);
    } else vorbereiten(s);
  }
  meisterStand(s);
}
// ---------- Link für eine einzelne Szene: zeigt immer nur sie, ohne Chat, Timer und Aufzug
let neuerCode = false;
function einzelStand(s) {
  if (!fassung && gemischt(s.fassung)) return;
  if (fassung && s.fassung !== fassung) neuerCode = true; // neuer Code: erst neu laden, wenn man es nicht sieht
  else fassung = s.fassung;
  merkeStand(s);
  anwenden(s);
}
if (EINZEL) addEventListener('obsSourceActiveChanged', () => neuerCode && !aktiv && location.reload());
function einzelBild(k) {
  const z = k ? zeichen(k) + (k.inhalt || '') : '';
  if (z === kzeichen) return (kn || []).forEach(([n, hinten]) => schneide(n, k, hinten));
  kzeichen = z;
  const alt = [...kasten.children];
  if (!k) {
    kn = null;
    return auf(null, alt);
  }
  const n = el('div', 'stueck ebene', kasten),
    e = document.body.dataset.ebene,
    l = [true, false].filter((hinten) => e === 'beide' || hinten === (e === 'hinten')).map((hinten) => [...ebene(k, hinten, n), hinten]);
  n.style.opacity = 0;
  kn = l.map(([x, , hinten]) => [x, hinten]);
  Promise.all(l.map(([, f]) => new Promise((r) => (f.onload = r)))).then(() => auf(n, alt));
  setTimeout(() => auf(n, alt), 6000);
}
// Neue Fassung: Ist die Quelle gerade nicht zu sehen, sofort neu laden. Sonst fährt der Aufzug davor
function neueFassung(s) {
  if (!aktiv || A === 'spiel' || HOCHK || (!s.aufzug && !BAR)) return location.reload();
  if (meister() && AUFZUG) {
    fassung = s.fassung;
    jetzt = s;
    neuesZiel({ neu: true });
  } else if (!s.aufzug) location.reload();
  else setTimeout(() => location.reload(), 15000);
}
// Letzten Stand aufheben: Ist unser Server beim Start von OBS nicht da, kommt die Bar trotzdem
const MERK = 'stand-' + (EINZEL ? location.pathname : A);
function merkeStand(s) {
  try {
    localStorage.setItem(MERK, JSON.stringify(s));
  } catch {}
}
if (!VOR)
  setTimeout(() => {
    if (Z || A === 'aufzug') return;
    try {
      const s = JSON.parse(localStorage.getItem(MERK));
      if (s) anwenden(s);
    } catch {}
  }, 3500);
function anwenden(s) {
  Z = s;
  if (EINZEL) return einzelBild(s.szene);
  if (HOCHK) return bar(s.hochbar);
  if (A !== 'spiel') bar(s.kulisse);
  if (HINTEN || A === 'aufzug') return;
  const V = s.ansichten[A];
  T.timer.style.width = s.masse.timer[0] + 'px';
  for (const n in T) if (n !== halte) setze(n, V[n]);
  kleide(T.timer, s.aussehen[A], 't timer' + (T.timer.classList.contains('weg') ? ' weg' : ''));
  zeige('chat', V.chat.an && !(BAR && s.kulisse && s.kulisse.chat));
  zeige('timer', V.timer.an && s.timer.sichtbar);
  tt.textContent = s.timer.titel;
  uhr();
}
function uhr() {
  if (!Z || EINZEL) return;
  const t = Z.timer,
    r = t.laeuft ? Math.max(0, t.ende - Date.now() - versatz) : t.rest,
    s = Math.ceil(r / 1000),
    h = Math.floor(s / 3600),
    x = [Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
  tz.textContent = h ? h + ':' + x : x;
  T.timer.classList.toggle('knapp', t.laeuft && s <= 10 && s > 0 && Date.now() % 1000 < 650);
}
setInterval(uhr, 200);

// ---------- Leitung
const EIN = {
  stand,
  rolle: (d) => window.brueckeRolle && window.brueckeRolle(d),
  obs: (d) => window.brueckeTu && window.brueckeTu(d),
  chat: (m) => HINTEN || HOCHK || A === 'aufzug' || chatRein(m),
  chatalt: (l) => {
    if (HINTEN || HOCHK || A === 'aufzug') return;
    chatAlt(l);
  },
  chatweg: (d) => chatWeg(d.id),
};
if (VOR) {
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== parent) return;
    const { n, d } = e.data || {};
    if (n === 'avatar') {
      const d2 = document.getElementById('dahinter');
      if (d2) kartStell(d2.kart, d);
    } else if (n === 'schnitt') {
      schneide(kn, d, false);
      schneide(dk, d, true);
    } else if (n === 'zieh') {
      halte = d.ende ? '' : d.teil;
      if (T[d.teil]) setze(d.teil, d);
    } else if (EIN[n]) EIN[n](d);
  });
  parent.postMessage({ n: 'bereit', ansicht: A }, location.origin);
} else {
  // Der Schlüssel steht hinter dem # im Link. Er reist nur im Kopf der Anfrage, nie in der Adresse, und taucht so in keinem Server-Protokoll auf
  const SCHLUESSEL = location.hash.slice(1);
  window.regieHole = (weg, o = {}) => fetch('/o/' + weg, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + SCHLUESSEL } });
  let chatweg = 0;
  const verbinde = async () => {
    let stopp = 0;
    const ab = new AbortController(),
      wache = () => {
        clearTimeout(stopp);
        stopp = setTimeout(() => ab.abort(), 60000); // der Server meldet sich alle 20 Sekunden
      };
    try {
      wache();
      const r = await regieHole('strom?art=' + (EINZEL ? 'einzel&szene=' + document.body.dataset.szene : A), { signal: ab.signal, cache: 'no-store' });
      // Szene gelöscht oder Link erneuert: nichts mehr zeigen, auch nicht nach einem Neustart
      if (EINZEL && r.status === 401) {
        localStorage.removeItem(MERK);
        anwenden({ szene: null });
      }
      if (!r.ok) throw 0;
      clearTimeout(chatweg);
      chatweg = 0;
      const leser = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let t = '';
      for (;;) {
        const { done, value } = await leser.read();
        if (done) break;
        wache();
        t += value;
        let i;
        while ((i = t.indexOf('\n\n')) >= 0) {
          const m = /^event: (\w+)\ndata: (.*)$/s.exec(t.slice(0, i));
          t = t.slice(i + 2);
          if (m && Object.hasOwn(EIN, m[1])) EIN[m[1]](JSON.parse(m[2]));
        }
      }
    } catch {}
    ab.abort(); // auch nach einem Fehler hier auf der Seite: sonst bliebe die alte Leitung offen und es würden immer mehr
    clearTimeout(stopp);
    // Ohne Verbindung erfahren wir nicht, was gelöscht wird. Nach 10 Sekunden darum lieber gar kein Chat im Bild
    chatweg ||= setTimeout(chatLeer, 10000);
    setTimeout(verbinde, EINZEL && Z && !Z.szene ? 30000 : 3000);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', verbinde);
  else verbinde();
  if (navigator.serviceWorker) navigator.serviceWorker.register('/sw.js', { scope: '/o/' }).catch(() => {});
}
