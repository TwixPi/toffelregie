// Beta: Wie sieht die Bar hochkant (9:16) auf dem Handy aus? Vorschau und Anleitung. Eingebaut wird sie mit der Datei für OBS
// Hochkant-Bilder hat eine Bar nur, wenn in feste.json „hoch“ steht und die Dateien …-hoch-vorne.html und …-hoch-hinten.html daliegen
const hochBars = () => Object.entries(Z.barvoll || {}).filter(([, k]) => k.hoch);
const HOCH = { id: '', zeichen: '', twitch: true, zone: false };
const hBuehne = $('div', { class: 'hbuehne' }),
  hHandy = $('div', { class: 'handy', role: 'img', 'aria-label': 'Hochkant-Vorschau im Handy' }, hBuehne),
  hWahl = $('div', { class: 'wahl' }),
  hLage = $('p', { class: 'klein' }),
  hSchalter = $('div', { class: 'wahl hschalter' });
const hPlatz = (e, x, y, b, h) => {
  e.style.cssText = `left:${x}px;top:${y}px;width:${b}px;height:${h}px`;
  return e;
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
function hAufbau(id, k) {
  const { bildschirm: s, avatar: v } = k.hoch,
    ebene = (n) => $('iframe', { title: '', tabindex: '-1', sandbox: 'allow-scripts', src: `/kulisse/${k.datei}-hoch-${n}.html?v=${k.inhalt}` });
  hBuehne.replaceChildren(
    ebene('hinten'),
    hPlatz($('div', { class: 'havatar', text: 'Toffels Avatar' }), v.x, v.y, v.b, v.h),
    ebene('vorne'),
    hPlatz($('div', { class: 'hspiel', text: 'Hier läuft das Spiel' }), s.x, s.y, s.b, s.h),
    $('div', { class: 'hzone' }, $('span', { text: 'Hier überdeckt Twitch nichts' })),
    hTwitch(),
  );
}
function hochkant() {
  const l = hochBars();
  // Nur laden, solange man hinsieht: Die Bewegung kostet sonst unnötig Leistung
  if (seite !== 'hoch' || !l.length) {
    if (HOCH.zeichen) hBuehne.replaceChildren();
    HOCH.zeichen = '';
    return;
  }
  if (!l.some(([id]) => id === HOCH.id)) HOCH.id = (l.find(([id]) => id === Z.kulisse) || l[0])[0];
  const k = Z.barvoll[HOCH.id],
    z = HOCH.id + k.inhalt;
  if (z !== HOCH.zeichen) {
    HOCH.zeichen = z;
    hAufbau(HOCH.id, k);
  }
  hBuehne.classList.toggle('mit-twitch', HOCH.twitch);
  hBuehne.classList.toggle('mit-zone', HOCH.zone);
  const um = (t, an, f) => {
    const b = knopf(t, () => {
      f();
      hochkant();
    });
    b.setAttribute('aria-pressed', an);
    return b;
  };
  hLage.textContent = Z.bruecke.hoch ? 'In OBS eingebaut und verbunden.' : 'In OBS noch nicht eingebaut.';
  hWahl.hidden = l.length < 2;
  hWahl.replaceChildren(...l.map(([id, b]) => um(b.name, id === HOCH.id, () => (HOCH.id = id))));
  hSchalter.replaceChildren(
    um('Twitch-App darüber', HOCH.twitch, () => (HOCH.twitch = !HOCH.twitch)),
    um('Freien Bereich zeigen', HOCH.zone, () => (HOCH.zone = !HOCH.zone)),
  );
}
new ResizeObserver(() => hBuehne.style.setProperty('--hs', hHandy.clientWidth / 1080)).observe(hHandy);
S.hoch.append(
  hHandy,
  $(
    'div',
    { class: 'spalte' },
    $(
      'section',
      null,
      $('h2', { text: 'Hochkant (Beta)' }),
      $('p', { text: 'So sieht der Stream aus, wenn jemand das Handy aufrecht hält. Am PC und Fernseher bleibt alles wie jetzt.' }),
      hLage,
      hWahl,
      hSchalter,
    ),
    $(
      'section',
      null,
      $('h2', { text: 'So kommt sie in OBS' }),
      $(
        'ol',
        { class: 'hschritte' },
        ...[
          'OBS ab Version 32 nehmen und die kostenlose Erweiterung „Aitum Vertical“ installieren.',
          'Unter „Einrichten“ die Datei für OBS neu herunterladen und mit Doppelklick öffnen.',
          'Verbinden und unten bei „Hochkant (Beta)“ auf „Hochkant einbauen“ drücken.',
          'In OBS unter Einstellungen → Stream „Enhanced Broadcasting“ anhaken und als zusätzliche Leinwand „Aitum Vertical“ wählen.',
        ].map((x) => $('li', { text: x })),
      ),
      $('p', { class: 'klein', text: 'Twitch nennt dafür mindestens 12,5 Mbit/s Upload. Den Chat legt Twitch selbst über das Bild, darum hat die Hochkant-Bar keine Chat-Tafel.' }),
      $('p', { class: 'klein', text: 'Hat eine Bar noch kein Hochkant-Bild, zeigt OBS dort solange die Weihnachtsbar.' }),
    ),
  ),
);
