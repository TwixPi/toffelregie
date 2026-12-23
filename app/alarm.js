// ---------- Alerts: Jeder hat auf jeder Bar und im Gameplay seinen eigenen Platz. Dieselben Anfasser auf „Regie“ (was live ist)
// und auf „Bars“ (jede Bar, auch ohne sie live zu schalten)
// Rahmen um den Alert selbst, nicht um die oft bildschirmgroße Quelle drumherum
const alarmKasten = (a, p) => {
  const [l, o, w, h] = a.m;
  return [p.x + l * p.b, p.y + o * a.r * p.b, w * p.b, h * a.r * p.b];
};
function anfasser(eltern, ortVon) {
  const da = new Map();
  // Im Gameplay steht der Alert, wo er in OBS steht
  const platz = (a, ort) => {
    if (ort !== 'spiel') return a.orte[ort] && a.orte[ort].b ? a.orte[ort] : null;
    const l = Z.quellen.filter((q) => q.ort === 'spiel' && q.id === a.id && q.b > 4),
      q = l.find((q) => q.jetzt) || l[0];
    return q ? { x: q.x, y: q.y, b: q.b } : null;
  };
  function griff(k) {
    let g = da.get(k);
    if (g) return g;
    g = $('button', { type: 'button', class: 'griff alarm' }, $('b'), $('i'));
    da.set(k, g);
    eltern.append(g);
    let letzt = 0;
    const sende = (n, ende) => {
      g.setze(n);
      if (ende || Date.now() - letzt > 140) {
        letzt = Date.now();
        g.melde(n);
      }
    };
    g.onpointerdown = (v) => {
      v.preventDefault();
      g.focus();
      g.setPointerCapture(v.pointerId);
      const p = { ...g.p },
        f = 1920 / eltern.clientWidth,
        X = v.clientX,
        Y = v.clientY,
        eck = v.target.tagName === 'I';
      let n = null;
      g.zieht = true;
      g.onpointermove = (m) => sende((n = g.rechne(p, (m.clientX - X) * f, (m.clientY - Y) * f, eck)));
      g.onpointerup = g.onpointercancel = () => {
        g.onpointermove = g.onpointerup = g.onpointercancel = null;
        if (n) sende(n, true);
        setTimeout(() => (g.zieht = false), 450);
      };
    };
    g.onkeydown = (v) => {
      const d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[v.key];
      if (!d) return;
      v.preventDefault();
      sende(g.rechne({ ...g.p }, d[0], d[1], false), true);
    };
    return g;
  }
  return () => {
    const ort = ortVon(),
      soll = new Set();
    if (Z.ich.chef && ort && Z.alarme) {
      for (const a of Z.alarme) {
        const p = platz(a, ort);
        if (!p || (!a.gemessen && p.b > 1500)) continue; // der Rahmen einer bildschirmgroßen Quelle wäre nur im Weg
        const k = 'a:' + a.id,
          g = griff(k),
          [l, o, w] = a.m;
        soll.add(k);
        if (g.zieht) continue;
        g.p = p;
        g.firstChild.textContent = a.titel;
        g.rechne = (p, dx, dy, eck) => {
          if (!eck) return { ...p, x: p.x + dx, y: p.y + dy };
          const b = Math.max(30 / w, Math.min(4000, p.b * Math.max(0.05, (w * p.b + dx) / (w * p.b))));
          return { b, x: p.x + l * (p.b - b), y: p.y + o * a.r * (p.b - b) };
        };
        g.setze = (n) => {
          g.p = n;
          ortg(g, ...alarmKasten(a, n));
        };
        g.melde = (n) => tu('alarmbox', { id: a.id, ort, x: n.x, y: n.y, b: n.b });
        g.setze(p);
      }
      // Noch kein Alert freigegeben oder ausgemessen: zeigen, wo sie landen werden
      if (!Z.alarme.some((a) => a.gemessen) && Z.zonen[ort]) {
        soll.add('zone');
        const g = griff('zone');
        if (!g.zieht) {
          g.firstChild.textContent = 'Hier kommen Alerts hin';
          g.rechne = (p, dx, dy, eck) =>
            eck
              ? { ...p, b: Math.max(120, Math.min(1920 - p.x, p.b + dx)), h: Math.max(80, Math.min(1080 - p.y, p.h + dy)) }
              : { ...p, x: Math.max(0, Math.min(1920 - p.b, p.x + dx)), y: Math.max(0, Math.min(1080 - p.h, p.y + dy)) };
          g.setze = (n) => {
            g.p = Z.zonen[ort] = n;
            ortg(g, n.x, n.y, n.b, n.h);
          };
          g.melde = (n) => tu('zone', { ort, x: n.x, y: n.y, b: n.b, h: n.h });
          g.setze(Z.zonen[ort]);
        }
      }
    }
    for (const [k, g] of da)
      if (!soll.has(k)) {
        g.remove();
        da.delete(k);
      }
  };
}
const regieAnfasser = anfasser(buehne, () => (sicht === 'spiel' ? 'spiel' : kid())),
  barsAnfasser = anfasser(qB, () => Q.id);

// ---------- Liste auf der Seite „Bars“. Welche Quellen dabei sind, legt Toffel in der Datei auf seinem PC fest
const alarmListe = $('ul', { class: 'liste leute' });
qLinks.append(
  $(
    'section',
    { class: 'feld' },
    $('h2', { text: 'Alerts und Einblendungen' }),
    $('p', {
      class: 'klein ab',
      text: 'StreamElements, Streamlabs, SoundAlerts oder was sonst in OBS liegt. Welche davon mitwandern, gibt Toffel in der Datei auf seinem PC frei, dort misst er sie auch aus. Danach passen sie sich von selbst in jede Bar ein. Verschiebst du einen oben im Bild, gilt das nur für diese Bar.',
    }),
    alarmListe,
  ),
);
function alarmSeite() {
  if (!Z.alarme) return;
  const k = JSON.stringify([Z.alarme.map((a) => [a.id, a.titel, a.gemessen, a.fehlt, a.orte[Q.id]?.hand]), Q.id]);
  if (alarmListe.dataset.k === k) return;
  alarmListe.dataset.k = k;
  alarmListe.replaceChildren(
    ...(Z.alarme.length
      ? Z.alarme.map((a) =>
          $(
            'li',
            {},
            $(
              'span',
              { class: 'wer' },
              $('b', { text: a.titel }),
              $('br'),
              $('span', {
                class: 'klein',
                text: a.fehlt
                  ? 'findet OBS nicht mehr. In der Datei neu auswählen und einbauen'
                  : a.gemessen
                    ? 'ausgemessen'
                    : 'noch nicht ausgemessen, bleibt darum, wo er in OBS liegt',
              }),
            ),
            a.orte[Q.id]?.hand ? knopf('Hier automatisch', () => tu('alarmbox', { id: a.id, ort: Q.id, auto: true })) : null,
          ),
        )
      : [$('li', { class: 'klein', text: 'Noch keiner freigegeben. Der lila Rahmen oben zeigt, wo sie auf dieser Bar landen.' })]),
  );
}
function einblendungenMalen() {
  regieAnfasser();
  barsAnfasser();
  alarmSeite();
}
