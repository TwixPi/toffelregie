// ---------- Der Aufzug: Seine Tore gehen zu, wenn die Bar wechselt und man es sieht (gezeichnet in tor.js). Genau eine Quelle führt: „Aufzug“, oder die Bar selbst, wenn es keinen Aufzug in OBS gibt.
// Regel: Nichts ändert sich, solange man es sehen könnte. Jeder Schritt wartet auf die Antwort der anderen Quellen, keine Uhrzeiten.
// Avatar, Spielbild und Alerts werden hinter den geschlossenen Toren umgestellt. Nichts davon fährt sichtbar mit: Eigene OBS-Quellen hinken einem bewegten Bild immer ein paar Bilder hinterher
const HALT = 700, // so lange rauscht der Schacht mindestens vorbei
  AUFZUG = A === 'aufzug',
  funk = !VOR && window.BroadcastChannel ? new BroadcastChannel('fahrt') : null;
const lade = (n) =>
  new Promise((g, f) => {
    const b = new Image();
    b.onload = () => (b.decode ? b.decode().then(() => g(b), () => g(b)) : g(b));
    b.onerror = f;
    b.src = `/a/${n}.webp`;
  });
// Die Tore liegen von Anfang an bereit. Fehlt ein Bild, geht es ohne: Dann wechselt die Bar mit einer Überblendung
let tor = null;
if ((AUFZUG || BAR || A === 'hoch') && !VOR) {
  const art = HOCHK ? 'hoch' : 'breit';
  Promise.all([lade(`tor-${art}-l`), lade(`tor-${art}-r`), lade('schacht'), document.fonts.load('700 60px Schmal').catch(() => {})])
    .then(([l, r, schacht]) => (tor = tore(el('canvas', 'tore'), { l, r, schacht }, HOCHK)))
    .catch(() => {});
}
const bilder = (n) =>
  document.hidden || !aktiv
    ? warte(40)
    : Promise.race([
        warte(150),
        new Promise((r) => {
          const f = () => (n-- ? requestAnimationFrame(f) : r());
          f();
        }),
      ]);

// ---------- Mitmacher (Bar und Hinten): laden eine neue Bar unsichtbar und tauschen erst auf Zuruf
let bereit = null,
  gehoert = 0,
  haelt = ''; // auf diese Bar wird absichtlich gewartet, dann nicht selbst wechseln
// Welche Bar diese Quelle zeigt
const meine = (s) => (HOCHK ? s.hochbar : s.kulisse);
function vorbereiten(s) {
  const k = meine(s),
    z = zeichen(k);
  if (bereit && bereit.z === z) {
    bereit.s = s;
    return;
  }
  if (bereit) {
    bereit.ab();
    if (bereit.n) bereit.n.remove();
  }
  let n = null,
    da = Promise.resolve();
  if (k) {
    const e = ebene(k, HINTEN, kasten);
    n = e[0];
    n.style.opacity = 0;
    da = new Promise((r) => {
      e[1].onload = r;
      setTimeout(r, 8000);
    });
  }
  // Kommt vorher schon die nächste Bar, meldet sich diese hier nie fertig: Dann darf niemand weiter auf sie warten
  let ab;
  const weg = new Promise((r) => (ab = r)),
    b = (bereit = { z, n, da: Promise.race([da, weg]), s, ab });
  setTimeout(() => {
    if (bereit === b && haelt !== b.z && Date.now() - gehoert > 2500) tausche(b.z);
  }, 3000);
} // niemand hat das Sagen: dann eben selbst
// Wartet nur, bis die neue Bar geladen ist, und ändert noch nichts
async function geladen(z) {
  for (let i = 0; i < 60 && kzeichen !== z && !(bereit && bereit.z === z); i++) await warte(40);
  const b = bereit;
  if (b && b.z === z) await b.da;
  return kzeichen === z || (bereit === b && !!b);
}
async function tausche(z) {
  for (let i = 0; i < 60 && kzeichen !== z && !(bereit && bereit.z === z); i++) await warte(40);
  const b = bereit;
  if (!b || b.z !== z) return kzeichen === z;
  await b.da;
  if (bereit !== b) return false;
  for (const x of [...kasten.children]) if (x !== b.n) x.remove();
  if (b.n) b.n.style.opacity = 1;
  kn = b.n;
  kzeichen = z;
  bereit = null;
  anwenden(b.s);
  await bilder(3);
  return true;
}
const TUT = {
  lebt: () => true,
  halt: (d) => ((haelt = String(d.z)), true),
  aktiv: () => aktiv,
  tausch: (d) => tausche(d.z),
  geladen: (d) => geladen(d.z),
  neuladen: () => {
    setTimeout(() => location.reload(), 30);
    return true;
  },
};
let fragenr = 0;
const offen = new Map(),
  ruf = (an, was, d) => funk && funk.postMessage({ ...d, an, was }); // an und was zuletzt: Beigaben dürfen die Adresse nie überschreiben
if (funk)
  funk.onmessage = async (e) => {
    const d = e.data;
    if (d.re) {
      const f = offen.get(d.re);
      if (f && d.von === f.an) {
        offen.delete(d.re);
        f.r(d.ok);
      }
      return;
    }
    if (d.da) {
      angekommen.add(d.da);
      return;
    }
    if ((d.an !== A && d.an !== 'alle') || !TUT[d.was]) return;
    gehoert = Date.now();
    const ok = await TUT[d.was](d);
    if (d.nr) funk.postMessage({ re: d.nr, von: A, ok });
  };
const angekommen = new Set();
window.barSteht = () => {
  if (funk) funk.postMessage({ da: A });
  window.barSteht = null;
};
// Fragt eine andere Quelle und wartet auf ihre Antwort. false: keine Antwort oder nein
function frage(an, was, d = {}, ms = 900) {
  if (an === A) return Promise.resolve(TUT[was](d));
  if (!funk) return Promise.resolve(false);
  const nr = ICH + ++fragenr;
  return new Promise((r) => {
    const t = setTimeout(() => {
      offen.delete(nr);
      r(false);
    }, ms);
    offen.set(nr, {
      an,
      r: (x) => {
        clearTimeout(t);
        r(x);
      },
    });
    ruf(an, was, { ...d, nr });
  });
}
const ICH = Math.random().toString(36).slice(2, 8) + '-';

// ---------- Wer das Sagen hat
let jetzt = null,
  steht = null,
  arbeit = null,
  ziel = null,
  fahrend = false;
const meister = () => !VOR && (AUFZUG || (BAR && !!jetzt && !jetzt.aufzug));
function meisterStand(s) {
  const erst = !jetzt;
  jetzt = s;
  if (erst) {
    steht = zeichen(s.kulisse);
    return;
  }
  if (!meister()) return;
  const soll = ziel && ziel.s ? zeichen(ziel.s.kulisse) : arbeit === null ? steht : arbeit;
  if (zeichen(s.kulisse) !== soll) neuesZiel({ s });
  else if (ziel && ziel.s) ziel.s = s;
}
function neuesZiel(d) {
  ziel = { ...ziel, ...d };
  if (!fahrend) fahre();
}
window.unterwegs = () => fahrend || !!arbeit;
const programm = () => (window.obsProgramm ? window.obsProgramm() : Promise.resolve(null)),
  name = (z) => ((z.s || jetzt).kulisse ? (z.s || jetzt).kulisse.name : '');
async function setzeQuelle(b) {
  const f = b && window.obsStell && (await window.obsStell(b.id).catch(() => null));
  if (f) await f(b);
}
const setzeAlarme = (u) => Promise.all((u.mehr || []).map(setzeQuelle));
// Bar tauschen und Spielbild (und Avatar, wenn er nicht mitfährt) umstellen
// Wurde still umgebaut, während jemand im Spiel war, wird beim Betreten der Bar noch einmal nachgestellt: Erst dann kennt OBS die Größen sicher
let still = false;
async function nachstellen() {
  if (!still || !jetzt) return;
  still = false;
  for (const ms of [0, 60, 250]) {
    await warte(ms);
    if (unterwegs() || (await programm()) === 'spiel') return;
    const u = jetzt.umbau || {};
    await Promise.all([setzeQuelle(u.spiel), setzeQuelle(u.avatar), setzeAlarme(u)]);
  }
}
// Erst laden lassen, dann alles auf einen Schlag: Rückt das Spielbild früher als die Bar, klafft ein Loch. halt(): vor dem Umstellen doch noch abbrechen
async function umbau(s, avatarAuch, halt) {
  const z = (arbeit = zeichen(s.kulisse)),
    u = s.umbau || {};
  if (z !== steht) {
    await Promise.all([frage('bar', 'geladen', { z }, 9000), s.hinten ? frage('hinten', 'geladen', { z }, 9000) : 0]);
    if (halt && (await halt())) {
      arbeit = null;
      return false;
    }
    await Promise.all([
      frage('bar', 'tausch', { z }, 9000),
      s.hinten ? frage('hinten', 'tausch', { z }, 9000) : 0,
      setzeQuelle(u.spiel),
      setzeAlarme(u),
    ]);
    steht = z;
  }
  arbeit = null;
  if (avatarAuch) await setzeQuelle(u.avatar);
  return true;
}
// Jemand schaltet in OBS auf die Bar: nachsehen, ob noch alles sitzt
window.szeneJetzt = (art) => {
  if (art !== 'bar' || !meister()) return;
  if (pausiert && ziel && !fahrend) setTimeout(() => !fahrend && ziel && fahre(), 250);
  else nachstellen();
};
// Hochkant hat eigene Tore (unten). Beide bewegen sich im selben Moment: Wer führt, sagt die Uhrzeit an und wartet mit dem Aufmachen, bis auch hochkant alles umgebaut ist
let treff = null,
  hochfaehrt = false,
  zugemacht = false;
async function treffen() {
  for (let i = 0; i < 200 && hochfaehrt && !treff && !ziel; i++) await warte(10);
}
const antworte = (um) => {
  if (treff) treff(um);
  treff = null;
};
let pausiert = false;
async function fahre() {
  fahrend = true;
  pausiert = false;
  ruf('alle', 'lebt');
  const puls = setInterval(() => ruf('alle', 'lebt'), 500);
  try {
    while (ziel) {
      const art = await programm(),
        z0 = ziel,
        s0 = z0.s || jetzt;
      if (zeichen(s0.kulisse) === steht && !z0.neu) {
        if (ziel === z0) ziel = null;
        continue;
      }
      // Nur die Bar-Ansicht ist eingebaut (Gameplay ist Beta) und es läuft etwas anderes: OBS zeichnet die Bar dann nicht, ein stiller Umbau blitzte beim Zurückkommen auf. Also warten, bis er wieder in der Bar ist
      if (art === '' && window.obsNurBar && window.obsNurBar()) {
        pausiert = true;
        for (const q of ['bar', 'hinten']) ruf(q, 'halt', { z: zeichen(s0.kulisse) });
        break;
      }
      // Sieht gerade niemand die Bar, wird still umgebaut
      if (!(art === null ? await frage('bar', 'aktiv') : art === 'bar')) {
        // Erst wenn die Überblendung ins Spiel durch ist, sonst sähe man den Tausch noch. Ist inzwischen etwas anders, von vorn
        if (art === 'spiel' && window.obsRuhig) {
          await window.obsRuhig();
          if (ziel !== z0 || (await programm()) !== 'spiel') continue;
        }
        ziel = null;
        if (z0.neu) await neuLaden();
        else {
          let ging = true;
          const tun = async () => {
            still = true;
            return (ging = await umbau(s0, true, () =>
              art === null ? frage('bar', 'aktiv') : programm().then((a) => a === 'bar'),
            ));
          };
          if (art === 'spiel' && window.obsVorzeichnen) await window.obsVorzeichnen(tun);
          else await tun();
          if (!ging && !ziel) ziel = { s: jetzt };
        }
        continue;
      }
      if (!tor) {
        ziel = null;
        if (z0.neu) await neuLaden();
        else await umbau(s0, true);
        continue;
      }
      const um = Date.now() + 70;
      zugemacht = true;
      ruf('hoch', 'hochzu', { um });
      await tor.zu(name(z0), um);
      for (;;) {
        const z = ziel,
          s = z.s || jetzt,
          t0 = performance.now();
        ziel = null;
        tor.nenne(name(z));
        if (z.neu) await neuLaden();
        await umbau(s, true);
        await warte(Math.max(0, HALT - (performance.now() - t0)));
        if (!ziel) await treffen();
        if (!ziel) break;
        antworte(0);
      }
      const uma = Date.now() + 50;
      antworte(uma);
      zugemacht = false;
      await tor.auf(uma);
    }
  } catch (e) {
    console.error('Fahrt', e);
    arbeit = null;
    zugemacht = false;
    if (tor) tor.auf();
  }
  clearInterval(puls);
  fahrend = false;
  antworte(1);
  if (ziel && !pausiert) fahre();
  else if (selbstneu) location.reload();
}
// Neue Fassung vom Server: hinter dem Vorhang neu laden, damit im Stream nichts flackert
let selbstneu = false;
async function neuLaden() {
  angekommen.clear();
  ruf('bar', 'neuladen');
  ruf('hinten', 'neuladen');
  for (let i = 0; i < 120 && !(angekommen.has('bar') && (!jetzt.hinten || angekommen.has('hinten'))); i++) await warte(50);
  await warte(900);
  selbstneu = true;
}

// ---------- Die Tore hochkant (Beta). Hier führt die Quelle „hoch“ selbst: Sie liegt über Avatar und Spielbild. Dahinter hilft „hochhinten“, und die Quelle „aufzug“ stellt auf Zuruf die Plätze in OBS.
// Welche Plätze das sind, erfährt „hoch“ nie: Es ruft nur „alles an seinen Platz“
let hsteht = null,
  hziel = null,
  harbeit = null, // wohin die Fahrt gerade geht. Ohne das löste jede Meldung vom Server unterwegs dieselbe Fahrt noch mal aus
  hzu = 0,
  hfaehrt = false;
function hochStand(s) {
  const z = zeichen(s.hochbar);
  if (hsteht === null) return void (hsteht = z);
  if (z === (hziel ? zeichen(hziel.hochbar) : harbeit === null ? hsteht : harbeit)) {
    if (hziel) hziel = s;
    return;
  }
  hziel = s;
  if (!hfaehrt) hochFahrt();
}
async function hochFahrt() {
  hfaehrt = true;
  const puls = setInterval(() => ruf('hochhinten', 'lebt'), 500),
    beide = (was, z) => Promise.all([frage('hoch', was, { z }, 9000), frage('hochhinten', was, { z }, 9000)]),
    schild = (s) => (s.kulisse ? s.kulisse.name : '');
  // Neue Bar laden, tauschen, Avatar, Spielbild und Alerts an ihren Platz
  const um = async () => {
    const s = hziel,
      z = (harbeit = zeichen(s.hochbar));
    hziel = null;
    if (tor) tor.nenne(schild(s));
    await beide('geladen', z);
    await beide('tausch', z);
    hsteht = z;
    harbeit = null;
    await frage('aufzug', 'hochplatz', {}, 1500);
  };
  ruf('hochhinten', 'lebt');
  ruf('aufzug', 'hochunterwegs', { ja: true });
  try {
    while (hziel) {
      if (!aktiv || !tor) {
        await um();
        continue;
      }
      // Zusammen mit den breiten Toren. Bewegen die sich nicht (nur die Ansicht gewechselt, Spielszene), eben allein
      for (let i = 0; i < 25 && Date.now() - hzu > 500; i++) await warte(10);
      const start = Date.now() - hzu > 500 ? Date.now() + 20 : hzu;
      hzu = 0;
      await tor.zu(schild(hziel), start);
      let auf = 0;
      while (!auf) {
        const t0 = performance.now();
        if (hziel) {
          await um();
          await warte(Math.max(0, HALT - (performance.now() - t0)));
        }
        // Antwort: Uhrzeit zum Aufmachen, 0 heißt „noch nicht, es geht weiter“, sonst (keine breite Fahrt) sofort
        const w = hziel ? 0 : await frage('aufzug', 'hochtreff', {}, 2500);
        if (!hziel && w !== 0) auf = w > 1 ? w : Date.now();
      }
      await tor.auf(auf);
    }
  } catch (e) {
    console.error('Tore hochkant', e);
    harbeit = null;
    if (tor) tor.auf();
  }
  clearInterval(puls);
  ruf('aufzug', 'hochunterwegs', { ja: false });
  harbeit = null;
  hfaehrt = false;
  if (hziel) hochFahrt();
}
if (A === 'hoch' && !VOR) TUT.hochzu = (d) => (hzu = Number(d.um) || 0);
if (AUFZUG && !VOR)
  Object.assign(TUT, {
    hochunterwegs: (d) => (hochfaehrt = !!d.ja),
    hochtreff: () => (zugemacht ? new Promise((r) => (treff = r)) : 1),
    hochplatz: () => (window.hochPlatz && window.hochPlatz(), true),
  });
// Fragt die Quelle „hoch“, ob sie da ist und gleich selbst fährt
window.hochFaehrt = () => frage('hoch', 'lebt', {}, 500);
