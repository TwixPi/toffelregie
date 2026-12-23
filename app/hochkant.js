// Beta: Wie sieht die Bar hochkant (9:16) auf dem Handy aus? Vorschau zum Anfassen. Eingebaut wird sie mit der Datei für OBS.
// Alles hier in 1080 x 1920. Jede Bar kann mehrere Ansichten haben (Seite, vorn), der Server liefert Plätze und Auswahl in Z.hoch
const hochBars = () => Object.keys(Z.hoch || {});
const HK = { id: '', zeichen: '', twitch: false, zone: false, fest: false };
const hBuehne = $('div', { class: 'hbuehne' }),
  hGriffe = $('div', { class: 'hgriffe' }),
  hHandy = $('div', { class: 'handy' }, hBuehne, hGriffe),
  hWahl = $('div', { class: 'wahl hschalter' }),
  hLage = $('p', { class: 'klein' }),
  hAnsicht = $('div', { class: 'wahl hschalter' }),
  hSchalter = $('div', { class: 'wahl hschalter' }),
  hAlerts = $('ul', { class: 'liste' }),
  hZurueck = knopf('Zurück auf Vorschlag', () => tu('hochbox', { key: hk().key, auto: true }), 'zwei');
const hStell = (e, x, y, b, h) => {
  e.style.left = x + 'px';
  e.style.top = y + 'px';
  e.style.width = b + 'px';
  e.style.height = h + 'px';
  return e;
};
// Die Ansicht, die gerade gezeigt und bearbeitet wird
const hk = () => {
  const b = Z.hoch[HK.id];
  return b.ansichten.find((a) => a.key === b.wahl);
};
// So liegt die Twitch-App ungefähr darüber. Maße nach der Vorlage auf help.twitch.tv: oben gut 6 %, der Chat ab etwa zwei Dritteln, je nach Handy anders
const hTwitch = () =>
  $(
    'div',
    { class: 'htwitch' },
    $('div', { class: 'hoben' }, $('i'), $('b', { text: 'Toffel' }), $('span', { text: 'Folgen' })),
    $(
      'div',
      { class: 'hchat' },
      ...[
        ['zuschauer_1', '#a79bff', 'Moin zusammen!'],
        ['zuschauer_2', '#5fe0b4', 'Sieht hochkant ja richtig gut aus'],
        ['zuschauer_3', '#ffb35c', 'Der Chat kommt von Twitch, nicht von uns'],
      ].map(([n, f, t]) => $('p', null, $('b', { style: 'color:' + f, text: n }), ' ' + t)),
      $('div', { class: 'heingabe', text: 'Nachricht senden' }),
    ),
  );
let hAvatar, hSpiel, hBeispiel;
function hAufbau(k) {
  const ebene = (n) => $('iframe', { title: '', tabindex: '-1', sandbox: 'allow-scripts', src: `/kulisse/hoch/${k.key}-${n}.html?v=${k.inhalt}` });
  hAvatar = $('div', { class: 'havatar', text: 'Toffels Avatar' });
  hSpiel = $('div', { class: 'hspiel', text: 'Hier läuft das Spiel' });
  hBeispiel = $('div', { class: 'hbeispiel' }, 'zuschauer_3', $('span', { text: 'folgt jetzt!' }));
  hBuehne.replaceChildren(
    hSpiel,
    ebene('hinten'),
    hAvatar,
    ebene('vorne'),
    hBeispiel,
    $('div', { class: 'hzone' }, $('span', { text: 'Hier überdeckt Twitch nichts' })),
    hTwitch(),
  );
}
// ---------- Anfasser. Schreibt beim Ziehen laufend zum Server, der gibt es an OBS weiter
const hDa = new Map();
function hGriff(teil, name, art) {
  let g = hDa.get(teil);
  if (g) return g;
  g = $('button', { type: 'button', class: 'griff ' + art }, $('b', { text: name }), $('i'));
  hDa.set(teil, g);
  hGriffe.append(g);
  let letzt = 0;
  const sende = (n, ende) => {
    g.p = n;
    hOrt(g);
    if (ende || Date.now() - letzt > 140) {
      letzt = Date.now();
      tu('hochbox', { key: hk().key, teil, x: n.x, y: n.y, b: n.b, ...(teil === 'zone' ? { h: n.h } : {}) });
    }
  };
  g.onpointerdown = (v) => {
    v.preventDefault();
    g.focus();
    g.setPointerCapture(v.pointerId);
    const p = { ...g.p },
      f = 1080 / hHandy.clientWidth,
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
    const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[v.key];
    if (!d) return;
    v.preventDefault();
    sende(g.rechne({ ...g.p }, d[0], d[1], false), true);
  };
  return g;
}
// Rahmen und das Bild darunter an ihren Platz. rahmen(p) liefert, was man sieht: beim Avatar die Figur, nicht die ganze Kameraquelle
function hOrt(g) {
  const [x, y, b, h] = g.rahmen(g.p);
  g.style.left = (x / 1080) * 100 + '%';
  g.style.top = (y / 1920) * 100 + '%';
  g.style.width = (b / 1080) * 100 + '%';
  g.style.height = (h / 1920) * 100 + '%';
  if (g.bild) g.bild(x, y, b, h);
}
function hPlaetze(k) {
  const soll = new Set(),
    setz = (teil, name, art, p, { rahmen, eck, bild }) => {
      soll.add(teil);
      const g = hGriff(teil, name, art);
      if (g.zieht) return;
      Object.assign(g, { p, rahmen, bild, rechne: (q, dx, dy, e) => (e ? eck(q, dx, dy) : { ...q, x: q.x + dx, y: q.y + dy }) });
      hOrt(g);
    },
    { m, r } = amass(),
    anteil = ([l, o, w, h], v) => ({
      rahmen: (p) => [p.x + l * p.b, p.y + o * v * p.b, w * p.b, h * v * p.b],
      eck: (p, dx) => {
        const b = Math.max(30 / w, Math.min(4000, p.b * Math.max(0.05, (w * p.b + dx) / (w * p.b))));
        return { b, x: p.x + l * (p.b - b), y: p.y + o * v * (p.b - b) };
      },
    });
  setz('spiel', 'Spielbild', 'schirm', k.plaetze.spiel, {
    rahmen: (p) => [p.x, p.y, p.b, (p.b * k.bildschirm.h) / k.bildschirm.b],
    eck: (p, dx) => ({ ...p, b: Math.max(200, Math.min(4000, p.b + dx)) }),
    bild: (...o) => hStell(hSpiel, ...o),
  });
  setz('avatar', 'Avatar', 'toffel', k.plaetze.avatar, {
    ...anteil(m, r),
    bild: (x, y, b, h) => {
      hStell(hAvatar, x, y, b, h);
      hAvatar.style.fontSize = Math.min(32, b / 5.5) + 'px';
      hAvatar.style.clipPath = `inset(0 0 ${Math.max(0, y + h - k.bildschirm.y + 6)}px 0)`;
    },
  });
  for (const a of Z.alarme || []) setz(a.id, a.titel, 'alarm', k.plaetze.alarme[a.id], anteil(a.m, a.r));
  // Solange kein Alert da ist: Fläche, in die sie sich später einpassen
  if (!(Z.alarme || []).length)
    setz('zone', 'Hier kommen Alerts hin', 'alarm', k.plaetze.zone, {
      rahmen: (p) => [p.x, p.y, p.b, p.h],
      eck: (p, dx, dy) => ({ ...p, b: Math.max(120, Math.min(1080 - p.x, p.b + dx)), h: Math.max(80, Math.min(1920 - p.y, p.h + dy)) }),
      bild: (...o) => hStell(hBeispiel, ...o),
    });
  hBeispiel.hidden = !!(Z.alarme || []).length;
  for (const [t, g] of hDa)
    if (!soll.has(t)) {
      g.remove();
      hDa.delete(t);
    }
}
function hochkant() {
  const l = hochBars();
  // Nur laden, solange man hinsieht: Die Bewegung kostet sonst unnötig Leistung
  if (seite !== 'hoch' || !l.length) {
    if (HK.zeichen) hBuehne.replaceChildren();
    HK.zeichen = '';
    return;
  }
  const laeuft = Z.kulisse ? Z.kulisse.id : '';
  if (!l.includes(HK.id)) HK.id = l.includes(laeuft) ? laeuft : l[0];
  const k = hk();
  if (k.key + k.inhalt !== HK.zeichen) {
    HK.zeichen = k.key + k.inhalt;
    hAufbau(k);
    for (const g of hDa.values()) g.remove();
    hDa.clear();
  }
  hPlaetze(k);
  hBuehne.classList.toggle('mit-twitch', HK.twitch);
  hBuehne.classList.toggle('mit-zone', HK.zone);
  hGriffe.hidden = HK.fest;
  const um = (t, an, f) => {
    const b = knopf(t, () => {
      f();
      hochkant();
    });
    b.setAttribute('aria-pressed', an);
    return b;
  };
  hLage.textContent =
    (Z.bruecke.hoch ? 'In OBS eingebaut. Was du hier schiebst, wandert dort sofort mit.' : 'In OBS noch nicht eingebaut. Die Plätze merkt sich die Regie trotzdem schon.') +
    (HK.id !== laeuft ? ' Du bearbeitest gerade eine Bar, die nicht läuft.' : '');
  hWahl.replaceChildren(...l.map((id) => um(Z.barvoll[id].name + (id === laeuft ? ' (läuft)' : ''), id === HK.id, () => (HK.id = id))));
  const b = Z.hoch[HK.id];
  hAnsicht.hidden = b.ansichten.length < 2;
  hAnsicht.replaceChildren(...b.ansichten.map((a) => um(a.name, a.key === b.wahl, () => tu('hochwahl', { id: HK.id, key: a.key }))));
  hSchalter.replaceChildren(
    um('Twitch-App darüber', HK.twitch, () => (HK.twitch = !HK.twitch)),
    um('Freien Bereich zeigen', HK.zone, () => (HK.zone = !HK.zone)),
    um('Rahmen ausblenden', HK.fest, () => (HK.fest = !HK.fest)),
  );
  hZurueck.disabled = !k.plaetze.hand;
  hAlerts.replaceChildren(
    ...(Z.alarme && Z.alarme.length
      ? Z.alarme.map((a) => $('li', {}, $('b', { text: a.titel }), $('span', { class: 'klein', text: a.gemessen ? ' ausgemessen' : ' noch nicht ausgemessen, der Rahmen zeigt die ganze Quelle' })))
      : [$('li', { class: 'klein', text: 'Noch keiner freigegeben.' })]),
  );
}
new ResizeObserver(() => hBuehne.style.setProperty('--hs', hHandy.clientWidth / 1080)).observe(hHandy);
const hSchritte = (...l) => $('ol', { class: 'hschritte' }, ...l.map((x) => $('li', { text: x })));
S.hoch.append(
  hHandy,
  $(
    'div',
    { class: 'spalte' },
    $(
      'section',
      null,
      $('h2', { text: 'Hochkant (Beta)' }),
      $('p', { text: 'So sieht der Stream aus, wenn jemand das Handy aufrecht hält. Zieh Avatar, Spielbild und Alerts dahin, wo du sie haben willst. Am farbigen Eck änderst du die Größe.' }),
      hLage,
      hWahl,
      hAnsicht,
      hSchalter,
      $('p', { class: 'hzurueck' }, hZurueck),
      $('p', { class: 'klein', text: 'Den Avatar sieht man nur hinter der Theke. Machst du das Spielbild größer, schneidet der Rahmen die Ränder ab, so kannst du heranzoomen.' }),
    ),
    $(
      'section',
      null,
      $('h2', { text: 'Alerts einsetzen' }),
      hAlerts,
      hSchritte(
        'Leg deinen Alert in OBS als Browserquelle an: in deine Bar-Szene oder, wenn er nur hochkant erscheinen soll, in die Szene bei Aitum Vertical.',
        'Öffne die Datei für OBS mit Doppelklick, verbinde dich und setz unter „Alerts und andere Einblendungen“ den Haken.',
        'Drück unten auf „Hochkant einbauen“. Danach hat der Alert hier seinen eigenen Rahmen zum Schieben.',
      ),
    ),
    $(
      'section',
      null,
      $('h2', { text: 'So kommt sie in OBS' }),
      hSchritte(
        'OBS ab Version 32 nehmen und die kostenlose Erweiterung „Aitum Vertical“ installieren.',
        'Unter „Einrichten“ die Datei für OBS neu herunterladen und mit Doppelklick öffnen.',
        'Verbinden und unten bei „Hochkant (Beta)“ auf „Hochkant einbauen“ drücken.',
        'In OBS unter Einstellungen → Stream „Enhanced Broadcasting“ anhaken und als zusätzliche Leinwand „Aitum Vertical“ wählen.',
      ),
      $('p', { class: 'klein', text: 'Für die virtuelle Kamera baut die Datei auf Wunsch die Szene „Regie Kamera“. Sie zeigt breit, hochkant oder beides, umgeschaltet wird auf der Seite „Regie“.' }),
      $('p', { class: 'klein', text: 'Twitch nennt dafür mindestens 12,5 Mbit/s Upload. Den Chat legt Twitch selbst über das Bild, darum hat die Hochkant-Bar keine Chat-Tafel.' }),
    ),
  ),
);
