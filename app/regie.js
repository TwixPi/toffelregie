// Der Kern der Regie: Stand auf der Platte, Bars, Plätze und die Befehle aus dem Dashboard. Kein Web, keine Anmeldung (die stehen in server.js).
// Was hier NICHT geht, weil es den Code dafür nicht gibt: Ton, Stream, Aufnahme, Szenenwechsel, Bildschirmfotos, Toffels Quellen an- oder ausschalten.
const fs = require('fs'),
  path = require('path'),
  c = require('crypto');

const zufall = (n) => c.randomBytes(n).toString('base64url');
const hash = (s) => c.createHash('sha256').update(s).digest('hex');
const gleich = (a, b) => {
  a = Buffer.from(String(a));
  b = Buffer.from(String(b));
  return a.length === b.length && c.timingSafeEqual(a, b);
};
// Steuerzeichen raus, Länge begrenzen. Alles, was jemand eintippt, geht hier durch
const text = (v, n) =>
  (typeof v === 'string' || typeof v === 'number' ? String(v) : '')
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .slice(0, n);
const zahl = (v, a, b, s = a) => {
  v = Number(v);
  return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : s;
};
const rund = Math.round;
// Nummer der Datei für Toffels PC, steht in ihr selbst. Meldet seine eine kleinere, sagt das Dashboard Bescheid
const DATEIFASSUNG = +/const FASSUNG = (\d+)/.exec(fs.readFileSync(path.join(__dirname, 'obs-datei', 'toffels-regie-obs.html'), 'utf8'))[1];

module.exports = ({ daten, material, besitzer, kanal, helfer, helfername, lokal, buehne, leitung }) => {
  // leitung: { alle(), obs(befehl) } schickt an Dashboards und OBS, gehört server.js

  // ---------- Stand
  const MASSE = { chat: [420, 420], timer: [280, 120] };
  const NEU = () => ({
    // Zwei getrennte Schlüssel: „schluessel“ zeigt nur die Einblendung. Mit „steuer“ weist sich die Datei auf Toffels PC aus, nur sie bekommt Befehle.
    // Beide sieht im Dashboard nur Toffel
    schluessel: zufall(24),
    steuer: zufall(24),
    ansichten: {
      bar: { chat: { x: 62, y: 790, b: 394, h: 226, g: 90, an: true }, timer: { x: 1590, y: 36, g: 100, an: true } },
      spiel: { chat: { x: 36, y: 380, b: 400, h: 360, g: 90, an: false }, timer: { x: 1640, y: 28, g: 85, an: true } },
    },
    aussehen: {
      bar: { schrift: 'klar', look: 'schlicht', farbe: '#fff3dc', akzent: '#53e6cb' },
      spiel: { schrift: 'klar', look: 'kontur', farbe: '#ffffff', akzent: '#ffbe55' },
    },
    kulisse: '',
    seit: 0,
    kulissen: {},
    mitgeliefert: {},
    boxen: {},
    // Hochkant (Beta): Plätze je Ansicht und welche Ansicht eine Bar zeigt
    hochplatz: {},
    hochwahl: {},
    // Jede Szene hat einen eigenen Link, der nur sie zeigt. Er wird aus „linksalz“ gerechnet, neue Szenen haben ihren also sofort. linknr zählt hoch, wenn jemand einen neuen macht
    linksalz: zufall(24),
    linknr: {},
    // Virtuelle Kamera (Beta): was die Szene „Regie Kamera“ in OBS zeigt
    kamera: 'beides',
    kamerada: false,
    // Was Toffel in seiner Datei freigegeben hat. Namen seiner OBS-Quellen stehen hier nicht, nur die Titel der Alerts
    frei: { avatar: null, spiel: false, alerts: [] },
    avatarbezug: null,
    api: { hash: '', live: false, zeit: 0, von: '' },
    zufall: { an: false, ohne: [] },
    decks: [],
    decknr: 0,
    archiv: [],
    timer: { titel: 'Gleich geht’s weiter', laeuft: false, ende: 0, rest: 300000, sichtbar: false },
    leute: {
      [besitzer]: { name: kanal, stand: 'erlaubt', rolle: 'chef', seit: Date.now() },
      ...(helfer ? { [helfer]: { name: helfername || 'Helfer', stand: 'erlaubt', rolle: 'chef', seit: Date.now() } } : {}),
    },
    sitzungen: {},
    protokoll: [],
  });
  const DATEI = path.join(daten, 'stand.json');
  fs.mkdirSync(daten, { recursive: true });
  let Z;
  try {
    Z = JSON.parse(fs.readFileSync(DATEI, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e; // kaputte Datei: lieber stehen bleiben als überschreiben
    Z = {};
  }
  // Nur bekannte Felder übernehmen: Was es nicht mehr gibt, verschwindet damit auch von der Platte
  Z = Object.fromEntries(Object.entries(NEU()).map(([k, v]) => [k, Z[k] ?? v]));

  let schreibt = null;
  function schreibe() {
    clearTimeout(schreibt);
    schreibt = null;
    try {
      fs.writeFileSync(DATEI + '.neu', JSON.stringify(Z), { mode: 0o600 });
      fs.renameSync(DATEI + '.neu', DATEI);
    } catch (e) {
      console.error('Speichern:', e.message); // zum Beispiel Platte voll: weiterlaufen, beim nächsten Mal klappt es vielleicht
    }
  }
  let geschlossen = false; // Bereich gelöscht: nichts mehr auf die Platte schreiben
  const zu = () => {
    geschlossen = true;
    clearTimeout(schreibt);
    clearTimeout(zt);
  };
  const merke = () => {
    if (!schreibt && !geschlossen) schreibt = setTimeout(schreibe, 300);
  };
  schreibe();

  // ---------- Protokoll: Jeder Befehl steht hier, von jedem, auch vom Betreiber. Niemand kann Einträge löschen.
  // Ab 300 fällt der älteste von dem weg, der die meisten hat: So kann keiner die Einträge der anderen hinausdrängen
  function notiere(wer, was) {
    const alt = Z.protokoll[0];
    if (alt && alt.name === wer && alt.was === was && Date.now() - alt.zeit < 60000) alt.zeit = Date.now();
    else Z.protokoll.unshift({ zeit: Date.now(), name: wer, was });
    if (Z.protokoll.length > 300) {
      const n = {};
      for (const p of Z.protokoll) n[p.name] = (n[p.name] || 0) + 1;
      const viel = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
      Z.protokoll.splice(
        Z.protokoll.findLastIndex((p) => p.name === viel),
        1,
      );
    }
    merke();
  }

  // ---------- Bars
  const SCHIRM = { x: 537, y: 366, b: 1120, h: 630 },
    TAFEL = { x: 64, y: 796, b: 388, h: 220 };
  // Feste Bars aus dem Material-Ordner: Vorder- und Hintergrund sind dort zwei fertige Dateien. Die Liste darf fehlen
  const BARS = path.join(material, 'bars'),
    FEST = {};
  if (fs.existsSync(path.join(BARS, 'feste.json')))
    for (const [id, k] of Object.entries(JSON.parse(fs.readFileSync(path.join(BARS, 'feste.json'), 'utf8')))) {
      if (!/^[a-z]{2,30}$/.test(id) || !/^[a-z0-9]+$/.test(k.datei)) throw Error('feste.json: „' + id + '“ passt nicht');
      // „inhalt“ hängt an der Adresse der Bar: Ändert sich die Datei, zeigt OBS nie mehr die alte aus seinem Zwischenspeicher
      const h = c.createHash('sha256');
      for (const e of ['vorne', 'hinten', '1440p-vorne', '1440p-hinten']) {
        const f = path.join(BARS, `${k.datei}-${e}.html`);
        if (fs.existsSync(f)) h.update(fs.readFileSync(f));
      }
      FEST[id] = { name: text(k.name, 40), datei: k.datei, alerts: k.alerts, inhalt: h.digest('hex').slice(0, 8) };
    }
  // Hochkant (Beta), alles auf 1080 x 1920. hoch.json: Schlüssel -> für welche Bar („fuer“: feste Bar, mitgeliefertes ZIP oder „name:…“), Plätze, Name der Ansicht.
  // Eine Bar darf mehrere Ansichten haben, zum Beispiel von der Seite und von vorn
  const HOCH = {};
  if (fs.existsSync(path.join(BARS, 'hoch.json')))
    for (const [key, k] of Object.entries(JSON.parse(fs.readFileSync(path.join(BARS, 'hoch.json'), 'utf8')))) {
      if (!/^[a-z][a-z-]{1,29}$/.test(key)) throw Error('hoch.json: „' + key + '“ passt nicht');
      const l = ['vorne', 'hinten'].map((e) => path.join(BARS, 'hoch', `${key}-${e}.html`));
      if (!l.every((f) => fs.existsSync(f))) continue;
      const h = c.createHash('sha256'),
        p = ({ x, y, b, h }) => ({ x: Number(x), y: Number(y), b: Number(b), h: Number(h) });
      for (const f of l) h.update(fs.readFileSync(f));
      HOCH[key] = { key, fuer: String(k.fuer), name: text(k.name, 40), bildschirm: p(k.bildschirm), avatar: p(k.avatar), alerts: p(k.alerts), inhalt: h.digest('hex').slice(0, 8) };
    }
  const eigen = (id) => (Object.hasOwn(Z.kulissen, id) ? Z.kulissen[id] : null),
    box = (ort) => (Object.hasOwn(Z.boxen, ort) ? Z.boxen[ort] : {}),
    neueBox = (ort) => (Z.boxen[ort] = box(ort));
  // Wo der Avatar in einer Bar stehen soll: linke obere Ecke und Breite der Figur selbst, ohne den leeren Rand der Kameraquelle
  const vorgabe = (id) => eigen(id)?.vorgabe || { x: 158, y: 330, b: 200 };
  // Neben dem Bildschirm steht der Avatar hinter der Theke, nie vor dem Spiel: Sein Bild endet unter dem Rahmen des Bildschirms
  const eigenRand = (k) => {
    const s = k.bildschirm,
      v = k.vorgabe || { x: 158, b: 200 },
      mitte = v.x + v.b / 2;
    if (!s) return null;
    return mitte <= s.x ? { r: s.x - 6 } : mitte >= s.x + s.b ? { l: s.x + s.b + 6 } : null;
  };
  function barvoll(id) {
    if (Object.hasOwn(FEST, id)) return { id, ...FEST[id], rand: { r: SCHIRM.x - 6 } };
    const k = eigen(id);
    if (!k) return null;
    const url = `${buehne}/b/${k.ordner}/${k.start.split('/').map(encodeURIComponent).join('/')}`;
    return { id, ...k, rand: eigenRand(k), seit: (Z.kulisse === id && Z.seit) || k.zeit, url };
  }
  const kulisse = () => barvoll(Z.kulisse);
  const alleBars = () => [...Object.keys(FEST), ...Object.keys(Z.kulissen)],
    // Bars von der KI sind gesperrt, bis ein Mensch sie freigibt. Archivierte bleiben gespeichert, tauchen aber nur auf der Seite „Bars“ auf
    gesperrt = (id) => eigen(id)?.frei === false,
    aktive = () => alleBars().filter((id) => !Z.archiv.includes(id) && !gesperrt(id)),
    imTopf = () => aktive().filter((id) => !Z.zufall.ohne.includes(id)),
    orte = () => ['spiel', ...alleBars()];

  // ---------- Plätze des Avatars. m: wo im Bild der Kamera die Figur steht (Anteile), r: Höhe durch Breite, s: Zuschnitt in OBS
  const mass = () => (Z.frei.avatar && Z.frei.avatar.m ? Z.frei.avatar : null);
  function passend(v) {
    const q = mass();
    if (!q) return v;
    const [l, o, b, h] = q.m,
      B = Math.min((1.5 * v.b) / (q.r * h), (1.45 * v.b) / b);
    return { x: rund(v.x + v.b / 2 - (l + b / 2) * B), y: rund(v.y + 1.56 * v.b - (o + h) * q.r * B), b: rund(B) };
  }
  const tafel = (id) => box(id).chat || (eigen(id) ? eigen(id).tafel || TAFEL : FEST[id] ? TAFEL : null);
  const kiste = (id) => ({
    avatar: box(id).avatar || (id ? passend(vorgabe(id)) : null),
    spiel: box(id).spiel || (id ? barvoll(id)?.bildschirm || SCHIRM : null),
    chat: tafel(id),
  });
  const ausschnitt = (s) =>
    Array.isArray(s) && s.length === 4 && s.every((v) => typeof v === 'number' && v >= 0 && v < 10) && s[2] > 0.001 && s[3] > 0.001
      ? s.map(Number)
      : null;
  // Zuschnitt, auf den sich die Plätze beziehen
  const bezug = (id) => {
    const s = mass()?.s || (box(id).avatar && Z.avatarbezug);
    return s ? { s } : {};
  };
  // Rahmen von einem Zuschnitt auf einen anderen umrechnen, ohne dass sich die Figur bewegt
  const umrechnen = (b, von, nach) => {
    const k = b.b / von[2];
    return { ...b, x: rund(b.x + (nach[0] - von[0]) * k), y: rund(b.y + (nach[1] - von[1]) * k), b: rund(nach[2] * k) };
  };

  // ---------- Plätze der Alerts. Jede Bar hat eine Fläche, in die sich jeder einpasst, bis ihn jemand auf dieser Bar von Hand schiebt
  const GAMEPLAY = { x: 610, y: 30, b: 700, h: 300 };
  const ueber = (a, b) =>
    !!a && !!b && Math.min(a.x + a.b, b.x + b.b) - Math.max(a.x, b.x) > 4 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 4;
  function freieFlaeche(id) {
    const s = barvoll(id)?.bildschirm || SCHIRM,
      b = Math.min(700, Math.max(300, s.b - 350)),
      oben = { x: s.x, y: 20, b, h: s.y - 45 },
      unten = { x: s.x, y: s.y + s.h + 30, b, h: 1080 - s.y - s.h - 50 };
    const passt = [oben, unten].filter((f) => f.h >= 190 && !ueber(f, tafel(id))).sort((x, y) => y.h - x.h)[0];
    return passt || { x: rund(s.x + s.b * 0.25), y: s.y + 20, b: rund(s.b / 2), h: rund(s.h * 0.4) };
  }
  const zone = (ort) => box(ort).zone || (ort === 'spiel' ? GAMEPLAY : barvoll(ort)?.alerts || freieFlaeche(ort));
  const einpassen = (z, a) => {
    const [l, o, w, h] = a.m,
      b = Math.min(z.b / w, z.h / (a.r * h), 1.2 * a.px); // größer als 1,2-fach würde er unscharf
    return { x: rund(z.x + z.b / 2 - (l + w / 2) * b), y: rund(z.y + z.h / 2 - (o + h / 2) * a.r * b), b: rund(b) };
  };
  const vonHand = (ort, id) => (box(ort).alarme || {})[id],
    alarmplatz = (ort, a) => vonHand(ort, a.id) || (a.m ? einpassen(zone(ort), a) : null);

  // ---------- Was OBS stellen soll. Die Datei auf Toffels PC prüft noch mal selbst, ob sie das darf
  const stellplan = (id) => {
    const k = kiste(id),
      o = { mehr: Z.frei.alerts.map((a) => ({ id: a.id, ...alarmplatz(id, a) })).filter((a) => a.b) };
    // Noch nicht ausgemessen und nie von Hand gestellt: dann bleibt er, wo Toffel ihn hingestellt hat
    if (Z.frei.avatar && (mass() || box(id).avatar))
      o.avatar = { id: 'avatar', x: k.avatar.x, y: k.avatar.y, b: k.avatar.b, ...bezug(id), rand: barvoll(id)?.rand || null };
    if (Z.frei.spiel && k.spiel) o.spiel = { id: 'spiel', x: k.spiel.x, y: k.spiel.y, b: k.spiel.b };
    return o;
  };
  let verpasst = false;
  function setzKisten(id) {
    const p = stellplan(id),
      l = [p.avatar, p.spiel, ...p.mehr].filter(Boolean);
    if (!l.length) return;
    if (!B.da) verpasst = true;
    leitung.obs({ tat: 'stell', ort: 'bar', boxen: l });
  }
  // ---------- Hochkant (Beta). Hat die laufende Bar kein Hochkant-Bild, steht dort die erste, die eins hat
  const hochAnsichten = (id) =>
      Object.values(HOCH).filter((h) => (h.fuer.startsWith('name:') ? eigen(id)?.name === h.fuer.slice(5) : h.fuer === id || Z.mitgeliefert[h.fuer]?.id === id)),
    hochVon = (id) => {
      const l = hochAnsichten(id);
      return l.find((h) => h.key === Z.hochwahl[id]) || l[0] || null;
    };
  const hochbar = () => {
    const id = [Z.kulisse, ...alleBars()].find((x) => x && hochVon(x));
    return id ? { id: 'hoch:' + hochVon(id).key, bar: id, datei: 'hoch', ...hochVon(id) } : null;
  };
  const hochBox = (key) => (Object.hasOwn(Z.hochplatz, key) ? Z.hochplatz[key] : {});
  // Vorschlag: Der Avatar steht gegenüber seinem vorgesehenen Platz genauso verschoben wie in der breiten Bar
  function hochAvatar(id, k) {
    if (hochBox(k.key).avatar) return hochBox(k.key).avatar;
    const a = kiste(id).avatar,
      v = vorgabe(id),
      g = k.avatar.b / v.b;
    // Von vorn passt der Versatz aus der Seitenansicht nicht: dort mittig auf den vorgesehenen Platz
    if (k.key !== hochAnsichten(id)[0].key && mass()) return passend(k.avatar);
    return { x: rund(k.avatar.x + (a.x - v.x) * g), y: rund(k.avatar.y + (a.y - v.y) * g), b: rund(a.b * g) };
  }
  const hochZone = (k) => hochBox(k.key).zone || k.alerts;
  // Nicht ausgemessene Alerts sind meist bildschirmgroße Quellen: die ganze Breite unter die Kopfzeile von Twitch
  const hochAlert = (k, a) => {
    const b = Math.min(1080, a.px);
    return (hochBox(k.key).alarme || {})[a.id] || (a.m ? einpassen(hochZone(k), a) : { x: rund((1080 - b) / 2), y: 130, b });
  };
  const hochPlaetze = (id, k) => ({
    avatar: hochAvatar(id, k),
    spiel: hochBox(k.key).spiel || k.bildschirm,
    zone: hochZone(k),
    alarme: Object.fromEntries(Z.frei.alerts.map((a) => [a.id, hochAlert(k, a)])),
    hand: Object.keys(hochBox(k.key)).filter((x) => x !== 'alarme' || Object.keys(hochBox(k.key).alarme).length).length > 0,
  });
  function hochplan() {
    const k = hochbar();
    if (!k) return [];
    const p = hochPlaetze(k.bar, k),
      l = [];
    if (Z.frei.spiel) l.push({ id: 'spiel', ...p.spiel });
    // Hinter der Theke endet er über dem Bildschirm, sonst stünde er vor dem Spiel
    if (Z.frei.avatar && (mass() || box(k.bar).avatar || hochBox(k.key).avatar)) l.push({ id: 'avatar', ...p.avatar, ...bezug(k.bar), unten: k.bildschirm.y - 6 });
    for (const a of Z.frei.alerts) l.push({ id: a.id, ...p.alarme[a.id] });
    return l;
  }

  // ---------- Links für einzelne Szenen: immer genau diese Szene, egal was gerade läuft. „hoch-…“ ist eine Hochkant-Ansicht
  // Ein solcher Link kann nichts anderes: kein Chat, kein Timer, keine Plätze, nichts steuern
  const einzelIds = () => [...alleBars(), ...Object.keys(HOCH).map((k) => 'hoch-' + k)];
  const einzelSchluessel = (id) =>
    c.createHmac('sha256', Z.linksalz).update(`${id}:${Object.hasOwn(Z.linknr, id) ? Z.linknr[id] : 0}`).digest('base64url').slice(0, 32);
  function einzel(id) {
    if (!einzelIds().includes(id)) return null;
    if (id.startsWith('hoch-')) return { id, datei: 'hoch', key: id.slice(5), inhalt: HOCH[id.slice(5)].inhalt };
    if (gesperrt(id)) return null; // von der KI und noch nicht freigegeben: bleibt leer
    const { datei, inhalt, ordner, url, bildschirm, fenster, umriss, davor } = barvoll(id);
    return { id, datei, inhalt, ordner, url, bildschirm, fenster, umriss, davor, seit: eigen(id)?.zeit };
  }

  // ---------- Meldungen aus OBS (nur von der Datei auf Toffels PC)
  const B = { da: false, zeit: 0, art: '', quellen: [], lage: '', datei: 0, hoch: false, hochda: [], nurbar: false, kamera: false };
  // Liefert, ob sich etwas geändert hat
  function gemeldet(d) {
    if (!d || typeof d !== 'object') return false;
    const { marke, ...rest } = d,
      neu = JSON.stringify(rest),
      gleich = neu === B.zuletzt;
    B.zuletzt = neu;
    B.zeit = Date.now();
    if (gleich) return false;
    B.datei = zahl(d.datei, 0, 1e6, 0);
    B.lage = ['da', 'weg', 'passwort', 'ohne', 'leinwand'].includes(d.lage) ? d.lage : 'weg';
    B.da = B.lage === 'da';
    B.hoch = B.da && d.hoch === true;
    B.kamera = B.da && d.kamera === true;
    if (B.kamera) Z.kamerada = true;
    B.nurbar = B.da && d.mitspiel === false;
    B.hochda = Array.isArray(d.hochda) ? d.hochda.slice(0, 20).map(String) : [];
    if (d.frei && typeof d.frei === 'object') freigabe(d.frei);
    const ids = ['avatar', 'spiel', ...Z.frei.alerts.map((a) => a.id)];
    B.quellen = (Array.isArray(d.quellen) ? d.quellen : [])
      .slice(0, 60)
      .filter((q) => q && ids.includes(q.id))
      .map((q) => ({
        id: q.id,
        ort: q.ort === 'spiel' ? 'spiel' : 'bar',
        jetzt: !!q.jetzt,
        x: zahl(q.x, -9999, 9999, 0),
        y: zahl(q.y, -9999, 9999, 0),
        b: zahl(q.b, 0, 9999, 0),
        h: zahl(q.h, 0, 9999, 0),
        s: ausschnitt(q.s),
      }));
    szenenart(['bar', 'spiel'].includes(d.art) ? d.art : '');
    // Bar gewechselt, während OBS weg war: jetzt nachholen
    if (B.da && verpasst && B.quellen.length) {
      verpasst = false;
      setzKisten(Z.kulisse);
    }
    return true;
  }
  const nachholen = () => (verpasst = true);
  function obsWeg() {
    B.da = false;
    B.lage = '';
    B.quellen = [];
    B.zuletzt = '';
  }
  const massZahlen = (d) => {
    if (!Array.isArray(d.m) || d.m.length !== 4) return null;
    return { m: d.m.map((v, i) => rund(zahl(v, i < 2 ? 0 : 0.01, 1, i < 2 ? 0 : 1) * 1e4) / 1e4), r: zahl(d.r, 0.02, 20, 1) };
  };
  // Welche Quellen die Regie verschieben darf, entscheidet allein die Datei auf Toffels PC. Der Server merkt sich nur, was sie gemeldet hat
  function freigabe(f) {
    const vorher = JSON.stringify(Z.frei);
    let avatar = null;
    if (f.avatar && typeof f.avatar === 'object') {
      const s = ausschnitt(f.avatar.s);
      avatar = { ...(massZahlen(f.avatar) || {}), ...(s ? { s } : {}) };
      const alt = Z.frei.avatar?.s || Z.avatarbezug;
      // Anders zugeschnitten als beim letzten Mal: von Hand gestellte Plätze auf den neuen Zuschnitt umrechnen
      if (alt && s && alt.some((v, i) => Math.abs(v - s[i]) > 0.0006))
        for (const b of Object.values(Z.boxen)) if (b.avatar) b.avatar = umrechnen(b.avatar, alt, s);
      if (s) Z.avatarbezug = s;
    }
    const alerts = (Array.isArray(f.alerts) ? f.alerts : [])
      .slice(0, 12)
      .filter((a) => a && /^a[0-9a-f]{8,12}$/.test(a.id))
      .map((a) => ({ id: a.id, titel: text(a.titel, 60) || 'Alert', px: rund(zahl(a.px, 1, 8000, 1920)), ...(massZahlen(a) || {}) }));
    Z.frei = { avatar, spiel: !!f.spiel, alerts };
    if (JSON.stringify(Z.frei) === vorher) return;
    notiere('Toffels PC', 'Freigabe in OBS geändert');
    merke();
    setzKisten(Z.kulisse);
  }
  // Wo eine Quelle in OBS liegt, am liebsten in der Szene, die gerade läuft
  const inBar = (id) => {
    const l = B.quellen.filter((q) => q.ort === 'bar' && q.id === id && q.b > 4),
      q = l.find((q) => q.jetzt) || l[0],
      s = id === 'avatar' && (mass()?.s || Z.avatarbezug);
    return q && s && q.s ? umrechnen(q, q.s, s) : q;
  };

  // ---------- Bar wechseln
  let gewechselt = 0;
  function stelleBar(id) {
    if (Z.kulisse === id) return;
    Z.seit = Date.now();
    Z.kulisse = id;
    gewechselt = Date.now();
    if (!B.da) verpasst = true; // sonst stellt der Aufzug selbst um, sobald man es nicht sieht
  }
  // Der Reihe nach, oder zufällig aus dem Topf, wenn die Zufalls-Bar an ist
  function weiter() {
    const l = Z.zufall.an ? imTopf().filter((id) => id !== Z.kulisse) : aktive();
    if (l.length) stelleBar(Z.zufall.an ? l[c.randomInt(l.length)] : l[(l.indexOf(Z.kulisse) + 1) % l.length]);
    return 'Bar gewechselt: ' + (kulisse()?.name || '');
  }
  // Abgelaufen: Die Null steht noch zehn Sekunden da, dann verschwindet der Timer von selbst
  function timerAb() {
    const T = Z.timer;
    if (!T.laeuft || T.ende > Date.now() - (lokal ? 0 : 10000)) return false;
    Object.assign(T, { laeuft: false, rest: 0, sichtbar: false });
    notiere('Timer', 'Abgelaufen und ausgeblendet');
    return true;
  }
  // Zufalls-Bar: Geht Toffel ins Spiel, steht danach schon die nächste Bar bereit
  let zt = null;
  function szenenart(a) {
    const alt = B.art;
    B.art = a;
    if (a === alt) return;
    clearTimeout(zt);
    // Ist nur die Bar eingebaut, heißt alles andere „spielt gerade“
    if (alt !== 'bar' || !(a === 'spiel' || (B.da && B.nurbar)) || !Z.zufall.an) return;
    zt = setTimeout(
      () => {
        const l = imTopf().filter((id) => id !== Z.kulisse);
        if (!l.length) return;
        stelleBar(l[c.randomInt(l.length)]);
        notiere('Zufall', 'Nächste Bar: ' + kulisse().name);
        leitung.alle();
      },
      lokal ? 300 : 500,
    );
  }

  // ---------- Bars anlegen und ändern
  const szenen = require('./bars.js')(path.join(daten, 'szenen'));
  const kleineKiste = (d, a) => ({
    x: rund(zahl(d.x, -3500, 1900, a.x)),
    y: rund(zahl(d.y, -3000, 1060, a.y)),
    b: rund(zahl(d.b, 20, 4000, a.b)),
  });
  const flaeche = (r, a, kb = 120, kh = 80) => {
    const b = rund(zahl(r.b, kb, 1920, a.b)),
      h = rund(zahl(r.h, kh, 1080, a.h));
    return { x: rund(zahl(r.x, 0, 1920 - b, a.x)), y: rund(zahl(r.y, 0, 1080 - h, a.y)), b, h };
  };
  const pfad = (u) => (typeof u === 'string' && u.length <= 24000 && /^M[\dMLZ .-]+Z$/.test(u) ? u : null);
  const PLAETZE = ['bildschirm', 'fenster', 'umriss', 'davor', 'avatar', 'tafel', 'alerts'],
    nur = (o, l) => Object.fromEntries(l.filter((n) => n in o).map((n) => [n, o[n]]));
  let fertig = false; // beim Start gibt es noch keine Verbindung zu OBS
  function bereiche(id, k, d) {
    const b = box(id),
      da = (n) => d[n] && typeof d[n] === 'object';
    if ('name' in d) k.name = text(d.name, 40) || k.name;
    if ('bildschirm' in d) {
      k.bildschirm = da('bildschirm') ? flaeche(d.bildschirm, SCHIRM, 20, 20) : null;
      delete b.spiel;
    }
    if (da('tafel')) {
      k.tafel = flaeche(d.tafel, { x: 62, y: 790, b: 394, h: 226 }, 140, 60);
      delete b.chat;
    }
    if (da('alerts')) {
      k.alerts = flaeche(d.alerts, GAMEPLAY);
      delete b.zone;
    }
    // Was im Bildschirm vor dem Spiel hängt (Lichterkette, Spinnweben) als SVG-Pfad. Gilt nur für genau diesen Bildschirm
    if ('davor' in d || 'bildschirm' in d) k.davor = pfad(d.davor) || undefined;
    // Genauer Umriss als SVG-Pfad geht vor den Eckpunkten. Wer die Ecken ändert, verwirft ihn
    if ('umriss' in d || 'fenster' in d) k.umriss = pfad(d.umriss) || undefined;
    if ('fenster' in d)
      k.fenster =
        Array.isArray(d.fenster) && d.fenster.length >= 3
          ? d.fenster.slice(0, 60).map((p) => [rund(zahl(p && p[0], 0, 1920, 0)), rund(zahl(p && p[1], 0, 1080, 0))])
          : [];
    if (da('avatar')) {
      k.vorgabe = kleineKiste(d.avatar, vorgabe(id));
      delete b.avatar;
    }
    if (id === Z.kulisse && fertig) setzKisten(id);
  }
  const platzDa = () => {
    if (Object.values(Z.kulissen).reduce((x, k) => x + k.gross, 0) > 1500 * 1048576) throw 'Der Speicher ist voll. Lösche erst alte Bars.';
  };
  let letztePlaetze = {};
  function barNeu(teile, d, quelle) {
    if (Object.keys(Z.kulissen).length >= 30) throw 'Mehr als 30 Bars gehen nicht. Lösche erst alte.';
    if (!teile.length) throw 'Es fehlt die Szene.';
    platzDa();
    const f = szenen.lege(teile),
      id = 'k' + c.randomBytes(5).toString('hex');
    Z.kulissen[id] = {
      name: 'Neue Bar',
      ordner: f.ordner,
      start: f.start,
      gross: f.gross,
      quelle,
      frei: quelle !== 'api',
      chat: false,
      zeit: Date.now(),
      bildschirm: { ...SCHIRM },
      // prettier-ignore
      fenster: [[0, 300], [405, 330], [405, 611], [260, 623], [110, 637], [0, 644]],
    };
    // Neue Bars sind nicht von selbst im Zufallstopf, sonst käme eine halbfertige in den Stream
    if (quelle !== 'mit') Z.zufall.ohne.push(id);
    letztePlaetze = f.plaetze;
    bereiche(id, Z.kulissen[id], { ...nur(f.plaetze, ['name', ...PLAETZE]), ...d });
    return id;
  }
  function barTausch(id, teile) {
    platzDa();
    const k = Z.kulissen[id],
      f = szenen.lege(teile, k.ordner);
    Object.assign(k, { ordner: f.ordner, start: f.start, gross: f.gross, zeit: Date.now() });
    return f;
  }
  function kulisseWeg(id) {
    szenen.weg(Z.kulissen[id].ordner);
    delete Z.kulissen[id];
    delete Z.boxen[id];
    delete Z.linknr[id];
    Z.archiv = Z.archiv.filter((x) => x !== id);
    if (Z.kulisse === id) stelleBar(aktive()[0]);
  }

  // ---------- Schnittstelle für Toffels KI: legt Bars an und ändert eigene. In den Stream kommt nichts ohne Freigabe
  function platzprobleme(id) {
    const z = zone(id),
      v = vorgabe(id),
      s = barvoll(id).bildschirm || SCHIRM,
      l = [];
    if (ueber(z, tafel(id))) l.push('Die Fläche für Alerts liegt auf dem Chat. Verschieb „alerts“.');
    if (ueber(z, { x: v.x, y: v.y, b: v.b, h: rund(v.b * 1.6) })) l.push('Die Fläche für Alerts verdeckt Toffel. Verschieb „alerts“.');
    if (ueber(z, s) && Math.max(s.y, 1080 - s.y - s.h) >= 235)
      l.push('Die Fläche für Alerts verdeckt das Spiel, obwohl über oder unter dem Bildschirm Platz ist. Verschieb „alerts“.');
    if (z.b < 300 || z.h < 150) l.push('Die Fläche für Alerts ist sehr klein. Mindestens 300 x 150, besser 600 x 280.');
    return l;
  }
  const zeigBar = (id) => {
    const k = barvoll(id);
    return {
      id,
      name: k.name,
      bildschirm: k.bildschirm || SCHIRM,
      fenster: k.fenster || [],
      avatar: vorgabe(id),
      tafel: tafel(id),
      alerts: zone(id),
      live: Z.kulisse === id,
      freigegeben: !gesperrt(id),
      aenderbar: k.quelle === 'api',
      ...(k.ordner ? { ansehen: `${buehne}/ansehen/${k.ordner}`, probleme: [...szenen.pruefe(k.ordner), ...platzprobleme(id)] } : {}),
    };
  };
  const vonApi = (was) => {
    Z.api.zeit = Date.now();
    notiere('KI', was);
    leitung.alle();
  };
  const ki = {
    live: () => Z.api.live,
    liste: () => ({ bars: alleBars().map(zeigBar) }),
    anlegen(teile, x) {
      const id = barNeu(teile, x, 'api'),
        alles = PLAETZE.filter((n) => n !== 'umriss' && n !== 'davor').every((n) => n in letztePlaetze || x[n]);
      vonApi('Bar angelegt: ' + Z.kulissen[id].name);
      return {
        ok: true,
        ...zeigBar(id),
        hinweis:
          'Die Bar liegt im Dashboard und wartet auf Freigabe durch einen Menschen. Behebe „probleme“ und sieh dir „ansehen“ an.' +
          (alles
            ? ''
            : ' Achtung: Für fehlende Plätze gelten gerade die Standardplätze. Miss sie in deiner Szene aus und schick gleich plaetze.json hinterher.'),
      };
    },
    aendern(id, teile, x) {
      const k = eigen(id);
      if (!k) throw 'Diese Bar gibt es nicht.';
      if (k.quelle !== 'api') throw 'Diese Bar wurde nicht über die API angelegt und bleibt, wie sie ist.';
      if (Z.kulisse === id && !Z.api.live) throw 'Diese Bar ist gerade live. Ändern geht erst, wenn eine andere zu sehen ist.';
      // Erst sperren, dann ändern: Geht unterwegs etwas schief, darf der neue Inhalt nicht mit der alten Freigabe dastehen
      if (!Z.api.live) k.frei = false;
      if (teile.length) x = { ...nur(barTausch(id, teile).plaetze, PLAETZE), ...x };
      bereiche(id, k, x);
      vonApi('Bar geändert: ' + k.name);
      return { ok: true, ...zeigBar(id) };
    },
    zeigen(id) {
      if (!Z.api.live) throw 'Live schalten ist für die API nicht erlaubt. Das macht jemand im Dashboard.';
      if (!barvoll(id) || Z.archiv.includes(id)) throw 'Diese Bar gibt es nicht.';
      if (eigen(id)) eigen(id).frei = true;
      stelleBar(id);
      vonApi('Bar live geschaltet: ' + barvoll(id).name);
      return { ok: true };
    },
  };

  // Mitgelieferte Bars: einmal anlegen, neue Fassungen einspielen (von Hand Geschobenes bleibt). Wer eine löscht, bekommt sie nicht wieder
  for (const n of fs.existsSync(BARS) ? fs.readdirSync(BARS).filter((n) => n.endsWith('.zip')) : [])
    try {
      const d = fs.readFileSync(path.join(BARS, n)),
        v = hash(d).slice(0, 12),
        m = Z.mitgeliefert[n];
      if (!m) {
        const id = barNeu([[n, d]], {}, 'mit');
        Z.mitgeliefert[n] = { id, fassung: v };
        if (letztePlaetze.zufall === false) Z.zufall.ohne.push(id);
      } else if (m.fassung !== v) {
        if (eigen(m.id)) bereiche(m.id, eigen(m.id), nur(barTausch(m.id, [[n, d]]).plaetze, ['fenster', 'umriss', 'davor', 'alerts']));
        m.fassung = v;
      }
    } catch (e) {
      console.error('Mitgeliefert:', n, e);
    }
  // Gar keine Bar da: Dann gibt es wenigstens die kleine aus Code
  if (!alleBars().length) barNeu(['index.html', 'plaetze.json'].map((n) => [n, fs.readFileSync(path.join(__dirname, 'beispiel', n))]), {}, 'mit');
  // Es ist immer eine Bar gewählt, die es auch gibt
  if (!alleBars().includes(Z.kulisse)) Z.kulisse = aktive()[0] || alleBars()[0];
  fertig = true;
  merke();

  // ---------- Befehle aus dem Dashboard. chef: nur Chefs. Jeder gibt zurück, was im Protokoll steht
  const soll = (ok) => {
    if (!ok) throw 0;
  };
  const SICHT = (v) => (soll(v === 'bar' || v === 'spiel'), v),
    TEIL = (t) => (soll(Object.hasOwn(MASSE, t)), t),
    ORT = (o) => (soll(orte().includes(o)), o),
    BAR = (id) => (soll(alleBars().includes(String(id))), String(id)),
    ALARM = (i) => Z.frei.alerts.find((x) => x.id === i) || soll(false),
    ortname = (o) => (o === 'spiel' ? 'Gameplay' : barvoll(o)?.name || 'ohne Bar');
  const rest = (t) => (t.laeuft ? Math.max(0, t.ende - Date.now()) : t.rest);
  // Freigegeben wird genau die Fassung, die man gerade sieht. Hat die KI inzwischen etwas geändert, muss man neu hinschauen
  const freigeben = (id, ordner) => {
    if (eigen(id).ordner !== ordner) throw 'Die KI hat die Bar gerade geändert. Schau sie dir noch mal an.';
    eigen(id).frei = true;
  };
  const nurDaheim = () => {
    if (!B.da) throw 'OBS ist nicht verbunden.';
  };

  const TUN = {
    timer: {
      f(d) {
        const T = Z.timer,
          r = rest(T);
        if (d.tat === 'start') {
          T.ende = Date.now() + (r || zahl(d.min, 1, 600, 5) * 6e4);
          T.laeuft = T.sichtbar = true;
        } else if (d.tat === 'pause') {
          T.rest = r;
          T.laeuft = false;
        } else if (d.tat === 'plus') {
          T.rest = Math.max(0, Math.min(r + zahl(d.min, -600, 600, 1) * 6e4, 36e6));
          T.ende = Date.now() + T.rest;
        } else if (d.tat === 'setzen') {
          T.rest = zahl(d.min, 0, 600, 5) * 6e4;
          T.ende = Date.now() + T.rest;
        } else if (d.tat === 'zeigen') T.sichtbar = !!d.an;
        else if (d.tat === 'titel') {
          T.titel = text(d.titel, 40);
          return 'Timer-Text: „' + T.titel + '“';
        } else throw 0;
        // Start gedrückt, aber der Timer ist in Bar und Gameplay abgewählt: dann wieder zeigen, sonst passiert scheinbar nichts
        const a = Z.ansichten;
        if ((d.tat === 'start' || (d.tat === 'zeigen' && d.an)) && !a.bar.timer.an && !a.spiel.timer.an) a.bar.timer.an = a.spiel.timer.an = true;
        return 'Timer: ' + d.tat;
      },
    },
    zeigen: {
      f(d) {
        Z.ansichten[SICHT(d.ansicht)][TEIL(d.teil)].an = !!d.an;
        return `${d.teil === 'chat' ? 'Chat' : 'Timer'} ${d.an ? 'an' : 'aus'} (${d.ansicht === 'bar' ? 'Bar' : 'Gameplay'})`;
      },
    },
    platz: {
      chef: true,
      f(d) {
        const chat = TEIL(d.teil) === 'chat',
          e =
            chat && SICHT(d.ansicht) === 'bar' && Z.kulisse
              ? (neueBox(Z.kulisse).chat ||= { g: Z.ansichten.bar.chat.g, ...tafel(Z.kulisse) })
              : Z.ansichten[SICHT(d.ansicht)][d.teil];
        e.g = rund(zahl(d.g, 40, 250, e.g || 90));
        if (chat) {
          e.b = rund(zahl(d.b, 140, 1920, e.b));
          e.h = rund(zahl(d.h, 60, 1080, e.h));
        }
        const [b, h] = chat ? [e.b, e.h] : MASSE[d.teil].map((v) => (v * e.g) / 100);
        e.x = rund(zahl(d.x, 0, Math.max(0, 1920 - b), e.x));
        e.y = rund(zahl(d.y, 0, Math.max(0, 1080 - h), e.y));
        return `${chat ? 'Chat' : 'Timer'} verschoben (${d.ansicht === 'bar' ? ortname(Z.kulisse) : 'Gameplay'})`;
      },
    },
    zurueck: {
      chef: true,
      f(d) {
        Z.ansichten[SICHT(d.ansicht)] = NEU().ansichten[d.ansicht];
        if (d.ansicht === 'bar') delete box(Z.kulisse).chat;
        return 'Aufbau zurückgesetzt: ' + d.ansicht;
      },
    },
    kulisse: {
      f(d, p) {
        const id = BAR(d.id);
        if (Z.archiv.includes(id)) throw 'Diese Bar liegt im Archiv.';
        if (gesperrt(id)) {
          if (!p.chef) throw 'Diese Bar muss erst ein Chef freigeben.';
          freigeben(id, d.ordner);
          stelleBar(id);
          return 'Bar freigegeben und gewechselt: ' + kulisse().name;
        }
        stelleBar(id);
        return 'Bar gewechselt: ' + kulisse().name;
      },
    },
    frei: {
      chef: true,
      f(d) {
        const k = eigen(d.id);
        soll(k);
        freigeben(d.id, d.ordner);
        return 'Bar freigegeben: ' + k.name;
      },
    },
    bar: {
      chef: true,
      f(d) {
        const k = eigen(String(d.id));
        soll(k);
        bereiche(d.id, k, d);
        if ('chat' in d) k.chat = !!d.chat;
        return 'Bar angepasst: ' + k.name;
      },
    },
    box: {
      chef: true,
      f(d) {
        const id = BAR(d.id);
        neueBox(id).avatar = kleineKiste(d, kiste(id).avatar);
        if (id === Z.kulisse) setzKisten(id);
        return 'Avatar verschoben: ' + ortname(id);
      },
    },
    boxauto: {
      chef: true,
      f(d) {
        const id = BAR(d.id);
        delete box(id).avatar;
        if (id === Z.kulisse) setzKisten(id);
        return 'Avatar automatisch hingestellt: ' + ortname(id);
      },
    },
    // Toffel hat in OBS selbst alles hingeschoben: Plätze für die Bar übernehmen, die gerade zu sehen ist
    boxholen: {
      chef: true,
      f() {
        nurDaheim();
        // Kurz nach einem Wechsel stehen Avatar und Spielbild noch im Aufzug oder am Platz der alten Bar
        if (Date.now() - gewechselt < (lokal ? 250 : 6000) || B.zeit < gewechselt + (lokal ? 0 : 3000))
          throw 'Die Bar hat gerade erst gewechselt. Warte ein paar Sekunden und drück noch mal.';
        const b = neueBox(Z.kulisse),
          l = [];
        for (const w of ['avatar', 'spiel']) {
          const q = inBar(w);
          if (!q) continue;
          b[w] = { x: q.x, y: q.y, b: q.b };
          l.push(w === 'avatar' ? 'Avatar' : 'Spielbild');
        }
        for (const a of Z.frei.alerts) {
          const q = inBar(a.id);
          if (!q) continue;
          (b.alarme ||= {})[a.id] = { x: q.x, y: q.y, b: q.b };
          l.push(a.titel);
        }
        if (!l.length) throw 'In der Bar-Szene liegt davon gerade nichts.';
        return 'Platz aus OBS übernommen: ' + l.join(', ');
      },
    },
    alarmbox: {
      chef: true,
      f(d) {
        const a = ALARM(d.id),
          o = ORT(d.ort),
          p = d.auto ? null : kleineKiste(d, alarmplatz(o, a) || { x: 0, y: 0, b: 600 });
        // Im Gameplay gilt, wo die Quelle in OBS steht. In den Bars merkt sich der Server jeden Platz
        if (o !== 'spiel') {
          const l = (neueBox(o).alarme ||= {});
          if (p) l[a.id] = p;
          else delete l[a.id];
        }
        const z = p || alarmplatz(o, a);
        if (z && (o === 'spiel' || o === Z.kulisse)) leitung.obs({ tat: 'stell', ort: o === 'spiel' ? 'spiel' : 'bar', boxen: [{ id: a.id, ...z }] });
        return `${a.titel} verschoben: ${ortname(o)}`;
      },
    },
    zone: {
      chef: true,
      f(d) {
        const o = ORT(d.ort);
        neueBox(o).zone = flaeche(d, zone(o));
        if (o === Z.kulisse) setzKisten(o);
        return 'Fläche für Alerts verschoben: ' + ortname(o);
      },
    },
    hochbox: {
      chef: true,
      f(d) {
        const key = String(d.key);
        if (!Object.hasOwn(HOCH, key)) throw 'Diese Ansicht gibt es nicht.';
        const k = HOCH[key],
          b = hochBox(key),
          wo = 'Hochkant: ' + k.name;
        if (d.auto) {
          delete Z.hochplatz[key];
          return wo + ' auf Vorschlag zurückgestellt';
        }
        const p = kleineKiste(d, { x: 0, y: 0, b: 400 });
        if (d.teil === 'avatar') b.avatar = p;
        else if (d.teil === 'spiel') b.spiel = { ...p, b: Math.max(200, p.b), h: rund((Math.max(200, p.b) * k.bildschirm.h) / k.bildschirm.b) };
        else if (d.teil === 'zone') b.zone = { x: zahl(d.x, 0, 960, 0), y: zahl(d.y, 0, 1840, 0), b: zahl(d.b, 120, 1080, 480), h: zahl(d.h, 80, 1920, 300) };
        else (b.alarme ||= {})[ALARM(d.teil).id] = p;
        Z.hochplatz[key] = b;
        return wo + ' angepasst';
      },
    },
    hochwahl: {
      chef: true,
      f(d) {
        const id = BAR(d.id),
          h = hochAnsichten(id).find((x) => x.key === d.key);
        if (!h) throw 'Diese Ansicht gibt es nicht.';
        Z.hochwahl[id] = h.key;
        return `Hochkant-Ansicht: ${barvoll(id).name}, ${h.name}`;
      },
    },
    kamera: {
      chef: true,
      f(d) {
        const n = { breit: 'nur breit', hoch: 'nur hochkant', beides: 'breit und hochkant' };
        soll(typeof d.art === 'string' && Object.hasOwn(n, d.art));
        Z.kamera = d.art;
        return 'Virtuelle Kamera: ' + n[d.art];
      },
    },
    // Neuer Link für eine Szene: der alte zeigt sofort nichts mehr
    szenenlink: {
      chef: true,
      f(d) {
        soll(einzelIds().includes(d.id));
        Z.linknr[d.id] = (Object.hasOwn(Z.linknr, d.id) ? Z.linknr[d.id] : 0) + 1;
        const h = d.id.startsWith('hoch-') && HOCH[d.id.slice(5)];
        return 'Neuer Link für die Szene: ' + (h ? h.name + ' (hochkant)' : barvoll(d.id).name);
      },
    },
    archiv: {
      chef: true,
      f(d) {
        const id = BAR(d.id),
          n = barvoll(id).name;
        if (!d.an) {
          Z.archiv = Z.archiv.filter((x) => x !== id);
          return 'Aus dem Archiv geholt: ' + n;
        }
        const uebrig = aktive().filter((x) => x !== id);
        if (!uebrig.length) throw 'Eine Bar muss übrig bleiben.';
        if (Z.kulisse === id) stelleBar(uebrig[0]);
        if (!Z.archiv.includes(id)) Z.archiv.push(id);
        return 'Archiviert: ' + n;
      },
    },
    zufall: {
      chef: true,
      f(d) {
        if ('an' in d) Z.zufall.an = !!d.an;
        if ('id' in d) {
          const id = BAR(d.id);
          Z.zufall.ohne = Z.zufall.ohne.filter((x) => x !== id && alleBars().includes(x));
          if (!d.dabei) Z.zufall.ohne.push(id);
          return `Zufalls-Bar: ${ortname(id)} ${d.dabei ? 'dabei' : 'nicht dabei'}`;
        }
        return 'Zufalls-Bar ' + (Z.zufall.an ? 'an' : 'aus');
      },
    },
    kulisseweg: {
      chef: true,
      f(d) {
        soll(eigen(d.id));
        if (!aktive().some((x) => x !== d.id)) throw 'Eine Bar muss übrig bleiben. Hol erst eine andere aus dem Archiv.';
        const n = eigen(d.id).name;
        kulisseWeg(d.id);
        return 'Bar gelöscht: ' + n;
      },
    },
    // Zugang für Toffels KI. Der Schlüssel wird genau einmal angezeigt, gespeichert ist nur seine Prüfsumme
    api: {
      chef: true,
      f(d, p) {
        if (d.tat === 'neu') {
          const k = 'toffel_' + zufall(24);
          Z.api = { hash: hash(k), live: false, zeit: 0, von: p.id, ...(p.pw ? { pw: p.pw } : {}) };
          return { sagt: 'Neuer Schlüssel für die KI', antwort: { schluessel: k } };
        }
        if (d.tat === 'weg') {
          Z.api = { hash: '', live: false, zeit: 0, von: '' };
          return 'Schlüssel für die KI gelöscht';
        }
        soll(d.tat === 'live');
        Z.api.live = !!d.an;
        return 'KI darf Bars ' + (d.an ? 'selbst' : 'nicht selbst') + ' live schalten';
      },
    },
  };

  // Was die Einblendung in OBS braucht, mehr nicht
  const einblendung = (steuert, fuerAlle) => {
    const t = tafel(Z.kulisse),
      a = Z.ansichten;
    return {
      ...fuerAlle,
      kulisse: kulisse(),
      hochbar: hochbar(),
      jetzt: Date.now(),
      ansichten: t ? { ...a, bar: { ...a.bar, chat: { ...a.bar.chat, ...t } } } : a,
      masse: MASSE,
      aussehen: Z.aussehen,
      timer: Z.timer,
      kamera: Z.kamera,
      // Plätze für Toffels Quellen gehen nur an die Datei auf seinem PC
      ...(steuert ? { umbau: stellplan(Z.kulisse), hochplan: hochplan() } : {}),
    };
  };
  // Zusätzlich fürs Dashboard: erst alles, was Helfer sehen dürfen, dann das für Chefs
  const dashboard = (chef) => ({
    zufall: Z.zufall,
    kulissen: alleBars().map((id) => ({
      id,
      name: barvoll(id).name,
      fest: !!FEST[id],
      quelle: eigen(id)?.quelle,
      archiv: Z.archiv.includes(id),
      gesperrt: gesperrt(id),
    })),
    bruecke: { da: B.da, lage: B.lage, art: B.art, hoch: B.hoch, kamera: B.kamera || Z.kamerada, alteDatei: B.datei > 0 && B.datei < DATEIFASSUNG },
    ...(chef
      ? {
          frei: {
            avatar: !!Z.frei.avatar,
            gemessen: !!mass(),
            spiel: Z.frei.spiel,
            // Freigegeben, aber in OBS nicht mehr da: umbenannt oder gelöscht
            fehlt: B.da
              ? [Z.frei.avatar && 'avatar', Z.frei.spiel && 'spiel'].filter((id) => id && !B.quellen.some((q) => q.id === id && q.ort === 'bar'))
              : [],
          },
          avatarmass: mass(),
          quellen: B.quellen,
          boxen: Object.fromEntries(['', ...alleBars()].map((id) => [id, kiste(id)])),
          vonhand: Object.keys(Z.boxen).filter((id) => Z.boxen[id].avatar),
          zonen: Object.fromEntries(orte().map((o) => [o, zone(o)])),
          alarme: Z.frei.alerts.map((a) => ({
            ...a,
            m: a.m || [0, 0, 1, 1],
            r: a.r || 0.5625,
            gemessen: !!a.m,
            fehlt: B.da && !B.quellen.some((q) => q.id === a.id) && !B.hochda.includes(a.id),
            orte: Object.fromEntries(orte().map((o) => [o, { ...alarmplatz(o, a), hand: !!vonHand(o, a.id) }])),
          })),
          barvoll: Object.fromEntries(alleBars().map((id) => [id, barvoll(id)])),
          hoch: Object.fromEntries(
            alleBars()
              .filter((id) => hochVon(id))
              .map((id) => [id, { wahl: hochVon(id).key, ansichten: hochAnsichten(id).map((k) => ({ key: k.key, name: k.name, inhalt: k.inhalt, bildschirm: k.bildschirm, plaetze: hochPlaetze(id, k) })) }]),
          ),
          api: { an: !!Z.api.hash, live: Z.api.live, zeit: Z.api.zeit },
          protokoll: Z.protokoll,
        }
      : {}),
  });

  // prettier-ignore
  return {
    nachholen, timerAb, Z, B, TUN, FEST, SCHIRM, ki, szenen, HOCH, DATEIFASSUNG, notiere, merke, schreibe, zu, gemeldet, obsWeg, weiter, stelleBar, aktive, alleBars, barvoll, kulisse,
    einzel, einzelIds, einzelSchluessel, vorgabe, tafel, zone, barNeu, barTausch, eigen, einblendung, dashboard,
  };
};
Object.assign(module.exports, { zufall, hash, gleich, text, zahl });
