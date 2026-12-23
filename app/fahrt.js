// ---------- Der Aufzug: Er fährt vor, wenn die Bar wechselt und man es sieht. Genau eine Quelle führt: „Aufzug“, oder die Bar selbst, wenn es keinen Aufzug in OBS gibt.
// Regel: Nichts ändert sich, solange man es sehen könnte. Jeder Schritt wartet auf die Antwort der anderen Quellen, keine Uhrzeiten.
// Der Korb wackelt beim Fahren: Der genaue Ausschnitt (LUKE, in Korb-Pixeln) hängt darum am Korb selbst. Schacht und Korbinneres haben ein etwas größeres Loch, dessen Rand immer unter den Pfosten liegt
const PLAN = { rein: 500, raus: 380, mit: 640 },
  KACHEL = 745,
  LUKE = 'M119 353H582L637 409V861H625V832L621 827H80L78 830V861H71V401Z',
  GROB = [719, 341, 1194, 1255, 403, 873, 665, 395],
  grob = (x, y) => {
    const [a, b, c, d, e, f, g, h] = GROB;
    return `M${a + x} ${b + y}H${c + x}L${d + x} ${e + y}V${f + y}H${g + x}V${h + y}Z`;
  },
  AUFZUG = A === 'aufzug',
  HUNTEN = A === 'hochhinten',
  // Hochkant ist der Aufzug größer und nach oben und unten länger. um: Überstand des Schachts, weg: wie weit der Vorhang fahren muss
  MASS = HOCHK ? { um: 300, weg: [1800, 1800] } : { um: 130, weg: [1300, 1340] },
  funk = !VOR && window.BroadcastChannel ? new BroadcastChannel('fahrt') : null;
if ((AUFZUG || BAR || HOCHK) && !VOR) {
  document.fonts.load('700 60px Schmal').catch(() => {});
  vorhang.bilder = ['schacht', 'traeger', 'foerderkorb'].map((n) => {
    const b = new Image();
    b.src = `/a/${n}.webp`;
    b.decode && b.decode().catch(() => {});
    return b;
  });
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
function bild(n, eltern) {
  const e = el('img', 'stueck', eltern);
  e.alt = '';
  e.src = `/a/${n}.webp`;
  return e;
}
function vorhang(name) {
  const halter = HOCHK ? el('div', 'hochschacht') : null,
    v = el('div', 'vorhang', halter),
    f = el('div', 'schachtrahmen', v),
    wand = el('div', 'schacht', f),
    schatten = el('div', 'korbschatten', f),
    korb = el('div', 'korb', v),
    hinten = bild('foerderkorb', korb),
    tuer = bild('foerderkorb', korb),
    schild = el('div', 'schild', korb),
    t = el('span', '', schild);
  tuer.classList.add('tuer');
  el('div', 'traeger oben', v);
  el('div', 'traeger unten', v);
  const nenn = (n) => {
      t.textContent = n;
      t.style.transform = '';
      const b = t.offsetWidth;
      if (b > 392) t.style.transform = `scale(${392 / b})`;
    },
    fahr = (von, nach, ms, kurve) => {
      v.animate([{ transform: `translateY(${von}px)` }, { transform: `translateY(${nach}px)` }], {
        duration: ms,
        easing: kurve,
        fill: 'both',
      });
      return warte(ms + 20);
    };
  nenn(name);
  wand.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-KACHEL}px)` }], {
    duration: 330,
    iterations: Infinity,
  });
  korb.animate(
    [
      { transform: 'translate(0,0) rotate(0)' },
      { transform: 'translate(2px,-3px) rotate(.12deg)' },
      { transform: 'translate(-2px,2px) rotate(-.1deg)' },
      { transform: 'translate(1px,3px) rotate(.08deg)' },
      { transform: 'translate(0,0) rotate(0)' },
    ],
    { duration: 290, iterations: Infinity },
  );
  v.style.transform = `translateY(${-MASS.weg[0]}px)`;
  return {
    v,
    name: nenn,
    weg: () => (halter || v).remove(),
    luke: (an) => {
      f.style.clipPath = an ? `path(evenodd,"M0 0H1920V${1080 + 2 * MASS.um}H0Z${grob(0, MASS.um - 130)}")` : '';
      hinten.style.clipPath = an ? `path(evenodd,"M0 0H707V1240H0Z${LUKE}")` : '';
    },
    zu: () => fahr(-MASS.weg[0], 0, PLAN.rein, 'cubic-bezier(.25,.1,.3,1)'),
    auf: () => fahr(0, MASS.weg[1], PLAN.raus, 'cubic-bezier(.45,0,.8,.75)'),
  };
}

// ---------- Mitmacher (Bar und Hinten): laden eine neue Bar unsichtbar und tauschen erst auf Zuruf
let bereit = null,
  gehoert = 0,
  innen = null,
  wache = 0;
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
    if (bereit === b && Date.now() - gehoert > 2500) tausche(b.z);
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
  aktiv: () => aktiv,
  tausch: (d) => tausche(d.z),
  geladen: (d) => geladen(d.z),
  klar: async (d) => {
    B.classList.toggle('fahrt', !!d.ein);
    await bilder(2);
    return true;
  },
  innen: async (d) => {
    clearInterval(wache);
    if (!innen) return false;
    innen.v.style.opacity = d.ein ? 1 : 0;
    if (d.ein)
      wache = setInterval(() => {
        if (Date.now() - gehoert > 5000) {
          clearInterval(wache);
          innen.v.style.opacity = 0;
        }
      }, 1000);
    await bilder(2);
    return true;
  },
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
// Das Korbinnere steht in „hinten“ von Anfang an unsichtbar bereit
if ((HINTEN || HUNTEN) && !VOR) {
  innen = vorhang('');
  innen.v.style.transform = 'none';
  innen.v.style.opacity = 0;
  innen.v.style.clipPath = `path("${grob(0, -130)}")`;
}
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
  fahrend = false,
  vh = null,
  mit = null;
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
// Der echte Avatar fährt mit: OBS stellt ihn hinter die Luke im Korb, die Quelle „hinten“ zeigt dort das Innere des Korbs, die Bar ist solange durchsichtig. Ohne die Datei auf Toffels PC fährt der Korb leer
async function hoch(s) {
  const k = s.korb,
    setz = k && s.hinten && window.obsStell && (await window.obsStell(k.id).catch(() => null));
  const da = setz ? await Promise.all([frage('hinten', 'innen', { ein: true }), frage('bar', 'klar', { ein: true })]) : [];
  if (!da[0] || !da[1]) {
    frage('bar', 'klar', { ein: false });
    if (s.hinten) frage('hinten', 'innen', { ein: false });
    return { leer: true };
  }
  const y = (v) => setz({ ...k, y: k.y + v });
  await y(480);
  await warte(50);
  vh.luke(true);
  const f = { setz, k, an: true },
    t0 = performance.now();
  const lauf = () => {
    if (!f.an) return;
    const t = performance.now() - t0,
      u = weich(t / 190);
    y(480 * (1 - u) + (u === 1 ? Math.sin(t / 95) * 5 : 0));
    setTimeout(lauf, u === 1 ? 33 : 16);
  };
  lauf();
  return f;
}
// Jemand schaltet mitten in der Fahrt direkt in OBS um: Luke sofort zu, der Korb fährt leer weiter
window.szeneJetzt = (art) => {
  if (art === 'bar' && meister()) nachstellen();
  const f = mit;
  if (art === 'bar' || !f || f.leer) return;
  f.an = false;
  f.leer = true;
  if (vh) {
    vh.luke(false);
  }
  frage('bar', 'klar', { ein: false });
  frage('hinten', 'innen', { ein: false });
  setzeQuelle(((jetzt || {}).umbau || {}).avatar);
};
async function runter(f, s) {
  if (f.leer) return;
  f.an = false;
  const t0 = performance.now();
  for (let u = 0; u < 1;) {
    u = klemm((performance.now() - t0) / 120);
    if (f.leer) return;
    f.setz({ ...f.k, y: f.k.y + 480 * u * u });
    await warte(16);
  }
  vh.luke(false);
  await bilder(3);
  await warte(45);
  await Promise.all([
    setzeQuelle((s.umbau || {}).avatar),
    frage('bar', 'klar', { ein: false }),
    frage('hinten', 'innen', { ein: false }),
  ]);
}
// Hochkant fährt ein eigener Aufzug (unten). Beide gehen zusammen auf: Wer zuerst fertig ist, wartet auf den anderen, aber nie lange
let treff = null,
  hochfaehrt = false;
async function treffen() {
  for (let i = 0; i < 120 && hochfaehrt && !treff; i++) await warte(10);
  if (treff) treff(true);
  treff = null;
}
async function fahre() {
  fahrend = true;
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
      vh = vorhang(name(z0));
      ruf('hoch', 'hochlos');
      await warte(90);
      await vh.zu();
      let s;
      for (;;) {
        const z = ziel;
        ziel = null;
        s = z.s || jetzt;
        vh.name(name(z));
        const a = await programm();
        if (z.neu) {
          if (mit) {
            const f = mit;
            mit = null;
            await runter(f, s);
          }
          await neuLaden();
        }
        const t0 = performance.now();
        if (a !== 'spiel' && !mit) {
          mit = await hoch(s);
          if ((await programm()) === 'spiel') window.szeneJetzt('spiel');
        }
        await umbau(s, !mit || mit.leer);
        await warte(Math.max(0, PLAN.mit - (performance.now() - t0)));
        if (ziel) continue;
        if (mit) {
          const f = mit;
          mit = null;
          await runter(f, s);
        }
        if (ziel) continue;
        await treffen();
        if (ziel) continue;
        break;
      }
      await vh.auf();
      vh.weg();
      vh = null;
    }
  } catch (e) {
    console.error('Fahrt', e);
    mit = arbeit = null;
    if (vh) {
      vh.weg();
      vh = null;
    }
    frage('bar', 'klar', { ein: false });
    frage('hinten', 'innen', { ein: false });
  }
  clearInterval(puls);
  fahrend = false;
  if (treff) treff(true);
  if (ziel) fahre();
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

// ---------- Aufzug hochkant (Beta). Hier führt die Quelle „hoch“ selbst: Sie liegt über Avatar und Spielbild. Dahinter hilft „hochhinten“, und die Quelle „aufzug“ stellt auf Zuruf die Plätze in OBS.
// Welche Plätze das sind, erfährt „hoch“ nie: Es ruft nur „in den Korb“ und „an den Platz“
let hsteht = null,
  hziel = null,
  harbeit = null, // wohin die Fahrt gerade geht. Ohne das löste jede Meldung vom Server unterwegs dieselbe Fahrt noch mal aus
  hlos = 0,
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
    beide = (was, d, ms) => Promise.all([frage('hoch', was, d, ms), frage('hochhinten', was, d, ms)]),
    platz = () => frage('aufzug', 'hochplatz', {}, 1500);
  ruf('hochhinten', 'lebt');
  ruf('aufzug', 'hochunterwegs', { ja: true });
  let v = null;
  try {
    while (hziel) {
      let s = hziel;
      if (!aktiv) {
        hziel = null;
        harbeit = zeichen(s.hochbar);
        await beide('geladen', { z: zeichen(s.hochbar) }, 9000);
        await beide('tausch', { z: zeichen(s.hochbar) }, 9000);
        hsteht = zeichen(s.hochbar);
        harbeit = null;
        await platz();
        continue;
      }
      // Zusammen mit dem breiten Aufzug losfahren. Fährt der nicht (nur die Ansicht gewechselt, Spielszene), eben allein
      for (let i = 0; i < 20 && Date.now() - hlos > 400; i++) await warte(10);
      hlos = 0;
      v = vorhang(s.kulisse ? s.kulisse.name : '');
      await warte(90);
      await v.zu();
      while (hziel) {
        s = hziel;
        hziel = null;
        const z = (harbeit = zeichen(s.hochbar)),
          tief = 620; // so weit unter der Luke, dass auch ein großer Avatar ganz weg ist
        let t1 = performance.now();
        v.name(s.kulisse ? s.kulisse.name : '');
        // Erst fertig laden: Das Auspacken der neuen Bar hält sonst den Avatar beim Auftauchen an
        await beide('geladen', { z }, 9000);
        const drin = await frage('aufzug', 'hochkorb', {}, 900);
        await frage('hoch', 'klar', { ein: true });
        let laeuft = drin && (await frage('hochhinten', 'innen', { ein: true }));
        const y = (n) => ruf('aufzug', 'hochy', { y: n });
        if (laeuft) {
          await warte(60);
          v.luke(true);
          t1 = performance.now();
          const lauf = () => {
            if (!laeuft) return;
            const t = performance.now() - t1,
              u = weich(t / 190);
            y(tief * (1 - u) + (u === 1 ? Math.sin(t / 95) * 5 : 0));
            setTimeout(lauf, u === 1 ? 33 : 16);
          };
          lauf();
        }
        if (laeuft) await warte(230); // oben angekommen, dann erst umbauen
        await beide('tausch', { z }, 9000);
        hsteht = z;
        harbeit = null;
        await warte(Math.max(0, PLAN.mit - (performance.now() - t1)));
        if (laeuft) {
          laeuft = false;
          t1 = performance.now();
          for (let u = 0; u < 1; ) {
            u = klemm((performance.now() - t1) / 120);
            y(tief * u * u);
            await warte(16);
          }
          v.luke(false);
          await bilder(3);
          await warte(45);
        }
        await Promise.all([platz(), frage('hoch', 'klar', { ein: false }), frage('hochhinten', 'innen', { ein: false })]);
        if (!hziel) await frage('aufzug', 'hochtreff', {}, 1200);
      }
      await v.auf();
      v.weg();
      v = null;
    }
  } catch (e) {
    console.error('Fahrt hochkant', e);
    if (v) v.weg();
    frage('hoch', 'klar', { ein: false });
    frage('hochhinten', 'innen', { ein: false });
    platz();
  }
  clearInterval(puls);
  ruf('aufzug', 'hochunterwegs', { ja: false });
  harbeit = null;
  hfaehrt = false;
  if (hziel) hochFahrt();
}
if (A === 'hoch' && !VOR) TUT.hochlos = () => (hlos = Date.now());
if (AUFZUG && !VOR)
  Object.assign(TUT, {
    hochunterwegs: (d) => (hochfaehrt = !!d.ja),
    hochtreff: () => (fahrend ? new Promise((r) => (treff = r)) : true),
    hochkorb: () => !!window.hochKorb && window.hochKorb(),
    hochy: (d) => window.hochY && window.hochY(Number(d.y) || 0),
    hochplatz: () => (window.hochPlatz && window.hochPlatz(), true),
  });
// Fragt die Quelle „hoch“, ob sie da ist und gleich selbst fährt
window.hochFaehrt = () => frage('hoch', 'lebt', {}, 500);
