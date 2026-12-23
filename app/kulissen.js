// ---------- Hintergrund der Ansicht: Beispielbild oder Twitch-Livebild. In OBS hinein sieht diese Seite nicht
let grund = 'bild';
const gwahl = $(
    'select',
    {
      id: 'grund',
      onchange: () => {
        grund = gwahl.value;
        grundbild();
      },
    },
    $('option', { value: 'bild', text: 'Beispielbild' }),
    $('option', { value: 'stream', text: 'Stream live von Twitch' }),
  ),
  ghin = $('p', { class: 'klein' }),
  live = $('div', { class: 'live', hidden: true });
teile.after($('div', { class: 'zeile ab' }, $('label', { for: 'grund', text: 'Hintergrund' }), $('div', { style: 'flex:1 1 220px' }, gwahl)), ghin);
buehne.prepend(live);
function grundbild() {
  const stream = grund === 'stream';
  live.hidden = !stream;
  rahmen.style.visibility = stream ? 'hidden' : 'visible';
  live.replaceChildren();
  buehne.style.backgroundImage = stream || (sicht === 'bar' && Z && Z.kulisse) ? 'none' : `url(/a/${sicht}.webp)`;
  ghin.textContent = stream ? 'Das Bild kommt ein paar Sekunden verspätet. Ist Toffel offline, siehst du seine Twitch-Tafel.' : '';
  if (stream)
    live.append(
      $('iframe', {
        title: 'Stream von ' + Z.kanal,
        src: `https://player.twitch.tv/?channel=${Z.kanal}&parent=${location.hostname}&muted=true&autoplay=true&controls=false`,
        allow: 'autoplay',
      }),
    );
}
const ortg = (g, x, y, b, h) => {
  g.style.left = x / 19.2 + '%';
  g.style.top = y / 10.8 + '%';
  g.style.width = b / 19.2 + '%';
  g.style.height = h / 10.8 + '%';
};

// ---------- Bar umschalten (alle), Zufalls-Bar (Chefs)
const barw = $('div', { class: 'zeile ab' }),
  wartetHin = $('p', { class: 'klein ab', hidden: true }),
  zuf = $('input', { type: 'checkbox', id: 'zuf', onchange: () => tu('zufall', { an: zuf.checked }) }),
  topf = $('div', { class: 'zeile topf' }),
  zufh = $('p', { class: 'klein', text: 'Geht Toffel ins Spiel, steht danach heimlich eine andere Bar bereit. Diese Bars sind im Topf:' }),
  zuffeld = $('section', { class: 'feld' }, $('label', { class: 'haken titelhaken', for: 'zuf' }, zuf, 'Zufalls-Bar'), zufh, topf);
rechts.prepend($('section', { class: 'feld' }, $('h2', { text: 'Welche Bar?' }), barw, wartetHin), zuffeld);
const nutzbar = () => Z.kulissen.filter((k) => !k.archiv && !k.gesperrt);
function barMalen() {
  const a = Z.kulisse ? Z.kulisse.id : '',
    w = Z.kulissen.filter((k) => k.gesperrt && !k.archiv).length,
    k = JSON.stringify([nutzbar(), a, w]);
  if (barw.dataset.k === k) return;
  barw.dataset.k = k;
  barw.replaceChildren(
    ...nutzbar().map((b) => {
      const e = knopf(b.name, () => tu('kulisse', { id: b.id }));
      e.setAttribute('aria-pressed', b.id === a);
      return e;
    }),
  );
  wartetHin.hidden = !w;
  wartetHin.textContent = !w ? '' : `${w === 1 ? 'Eine neue Bar wartet' : w + ' neue Bars warten'} unter „Bars“ auf Freigabe.`;
  if (grund === 'bild') grundbild();
}
function zufallMalen() {
  const c = Z.ich.chef,
    k = JSON.stringify([c, Z.zufall, nutzbar()]);
  if (zuffeld.dataset.k === k) return;
  zuffeld.dataset.k = k;
  zuffeld.hidden = !c;
  zuf.checked = Z.zufall.an;
  topf.hidden = zufh.hidden = !Z.zufall.an;
  topf.replaceChildren(
    ...nutzbar().map((x) => {
      const i = $('input', { type: 'checkbox', id: 'zt-' + x.id, onchange: () => tu('zufall', { id: x.id, dabei: i.checked }) });
      i.checked = !Z.zufall.ohne.includes(x.id);
      return $('label', { class: 'haken', for: 'zt-' + x.id }, i, x.name);
    }),
  );
}

// ---------- Einrichten. Nach dem OBS-Passwort fragt diese Seite nie
const kopiere = async (x, m = 'Kopiert') => {
  try {
    await navigator.clipboard.writeText(x);
  } catch {
    const a = $('textarea');
    a.value = x;
    document.body.append(a);
    a.select();
    document.execCommand('copy');
    a.remove();
  }
  sage(m);
};
const E1 = $('span', { class: 'stand' }),
  E2 = $('p', { class: 'warn ab', role: 'status', hidden: true }),
  E4 = $('p', {
    class: 'warn ab',
    hidden: true,
    text: 'Es gibt eine neue Fassung der Datei. Lade sie herunter, ersetze die alte am selben Platz und bau noch mal ein. Die alte läuft bis dahin weiter.',
  }),
  E3 = $('div', { class: 'zeile ab' }),
  EL = {},
  DL = $('ul', { class: 'liste leute', hidden: true });
const punkt = (ok, t) => $('span', { class: 'stand ' + (ok ? 'erlaubt' : 'wartet'), text: t });
const linkfeld = (v, n) => {
  const i = (EL[v] = $('input', { type: 'password', readonly: true, id: 'l-' + v }));
  return $(
    'div',
    { class: 'ab' },
    $('label', { for: 'l-' + v, text: n }),
    $(
      'div',
      { class: 'zeile', style: 'flex-wrap:nowrap' },
      i,
      knopf('Kopieren', () => kopiere(i.value, 'Link kopiert')),
    ),
  );
};
const schritte = (...l) => $('ul', { class: 'schritte' }, ...l.map((text) => $('li', { text })));
// Die Links sieht nur Toffel selbst: Wer sie hat, könnte sich als sein OBS ausgeben
const nurToffel = $(
    'span',
    {},
    knopf('Link für die Datei kopieren', () => kopiere(Z.steuerlink, 'Link kopiert. Jetzt in die Datei einfügen.')),
  ),
  nurToffelLinks = $(
    'div',
    {},
    linkfeld('bar', 'Bar-Szene, über dem Avatar'),
    linkfeld('hinten', 'Bar-Szene, unter dem Avatar und über dem Spiel'),
    linkfeld('spiel', 'Gameplay-Szene, ganz oben'),
  ),
  nurToffelNeu = $(
    'div',
    { class: 'ab' },
    knopf('Neue Links machen', () => confirm('Die jetzigen Links gehen dann sofort nicht mehr. Neue machen?') && tu('neuelinks')),
  );
// Toffel gibt das seiner KI, die auf dem Streaming-PC arbeitet. Wie sie einbaut, entscheidet sie, sie kennt sein OBS
const KIAUFTRAG = (o, code) => `Bau mir bitte Toffels Regie in mein OBS ein. Die Erklärung für dich steht hier, lies sie zuerst ganz: ${o}/ki

Du kennst mein OBS und weißt, wie ich es mag. Bau es so ein, wie es für mich am besten passt. Schau dir zuerst alles an und stell mir dann deine Fragen, alle auf einmal, einfach formuliert und mit deinem Vorschlag dazu. Fang erst an, wenn ich ja gesagt habe.

Mach vorher unbedingt ein Backup und zeig mir, wie ich sofort wieder zurück kann, falls mir etwas nicht gefällt.

Dein Einmal-Code (gilt 30 Minuten): ${code}`;
const kiTeil = $(
  'div',
  { class: 'ab kiteil' },
  $('h3', { text: 'Lass das deine KI machen' }),
  $('p', {
    text: 'Knopf drücken, den Text in deine KI auf dem Streaming-PC einfügen, ihre Fragen beantworten. Den Rest macht sie: Backup, einbauen, ausmessen, prüfen. Gefällt dir etwas nicht, liegt in „Dokumente → Toffels Regie“ eine Datei „ZURUECK - alles wie vorher“ zum Doppelklicken.',
  }),
  knopf(
    'Text für meine KI kopieren',
    async () => {
      const r = await fetch('/tun', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ was: 'kicode' }) }).catch(() => null),
        j = r ? await r.json().catch(() => ({})) : {};
      if (!j.code) return sage(j.fehler || 'Keine Verbindung. Probier es gleich nochmal.');
      kopiere(KIAUFTRAG(location.origin, j.code), 'Kopiert. Jetzt in deine KI einfügen, der Code gilt 30 Minuten.');
    },
    'haupt',
  ),
);
S.obs.append(
  $(
    'section',
    { class: 'feld' },
    $('h2', {}, 'In OBS einbauen ', E1),
    E2,
    E4,
    $('p', {
      class: 'ab',
      text: 'Eine einzige Datei auf dem Streaming-PC. Sie legt in OBS drei Quellen an (mit den Beta-Teilen Gameplay und Hochkant bis zu sechs) und verschiebt nur, was du dort freigibst: Avatar, Spielbild, Alerts. Dein OBS-Passwort bleibt auf deinem PC, im Speicher von OBS. Diese Webseite fragt nie danach.',
    }),
    kiTeil,
    $('h3', { text: 'Oder selbst von Hand' }),
    schritte(
      'Datei herunterladen und aus „Downloads“ in deine Dokumente verschieben. Dort muss sie liegen bleiben.',
      'Doppelklick auf die Datei. Sie öffnet sich im Browser und führt dich durch den Rest.',
      'Wenn sie nach deinem Regie-Link fragt: hier kopieren und dort einfügen.',
    ),
    $(
      'div',
      { class: 'zeile ab' },
      $('a', { class: 'knopf', href: '/datei', download: 'toffels-regie-obs.html', text: 'Datei herunterladen' }),
      nurToffel,
    ),
    $(
      'p',
      { class: 'klein ab' },
      'Du willst vorher wissen, was sie tut? ',
      $('a', { href: '/sicherheit', target: '_blank', text: 'Was darf die Regie?' }),
      ' Der Text der Datei ist lesbar, auch für deine KI: ',
      $('a', { href: '/code/obs-datei/toffels-regie-obs.html', target: '_blank', text: 'Datei ansehen' }),
    ),
    E3,
  ),
  $(
    'section',
    { class: 'feld' },
    $('h2', { text: 'Oder ganz ohne Zugriff auf OBS' }),
    $('p', {
      class: 'ab',
      text: 'Bars, Chat und Timer laufen auch so. Avatar, Spielbild und Alerts stellst du dann für jede Bar selbst hin. Je Link eine Browserquelle, Breite und Höhe wie die Leinwand.',
    }),
    nurToffelLinks,
  ),
  $(
    'section',
    { class: 'feld' },
    $('h2', { text: 'Stream Deck' }),
    $('p', {
      class: 'ab',
      text: 'Herunterladen, doppelklicken, fertig. Danach liegen links bei den Aktionen unter „Toffels Regie“ die Tasten zum Reinziehen:',
    }),
    schritte(
      'Bar (automatisch): auf so viele Tasten ziehen, wie du magst. Neue Bars kommen von selbst dazu, bei Platzmangel gibt es einen Pfeil zur nächsten Seite.',
      'Nächste Bar: ein Druck, und der Aufzug fährt vor.',
      'Barregie: öffnet eine eigene Seite mit allen Bars. Bar lange drücken und dann „Archivieren“ räumt sie weg.',
      'Platz merken: Avatar in OBS hinschieben, drücken, gespeichert.',
      'Archiv: öffnet diese Webseite.',
    ),
    $('form', { method: 'post', action: '/deck/plugin', class: 'ab' }, $('button', { class: 'haupt', text: 'Plugin herunterladen' })),
    $('p', {
      class: 'klein ab',
      text: 'In der Datei steckt ein eigener Schlüssel. Wer sie hat, kann Bars wechseln, archivieren und Plätze merken, mehr nicht. Trennen kannst du ihn hier jederzeit.',
    }),
    DL,
  ),
  $(
    'section',
    { class: 'feld' },
    $('h2', { text: 'Alles wieder loswerden' }),
    schritte(
      'Datei doppelklicken, verbinden, „Aus OBS entfernen“. Danach die Datei löschen.',
      'Stream-Deck-Plugin in der Stream-Deck-Software deinstallieren.',
      'In OBS unter Werkzeuge → WebSocket-Servereinstellungen ein neues Passwort machen. Das alte liegt sonst noch im Speicher von OBS.',
    ),
    $('p', {
      class: 'klein ab',
      text: 'Hat jemand die Links, der sie nicht haben soll? Mit neuen Links gehen die alten sofort nicht mehr, und du richtest die Datei einmal neu ein.',
    }),
    nurToffelNeu,
  ),
);
function einrichtenSeite() {
  const dk = JSON.stringify(Z.decks),
    k = JSON.stringify([Z.obslinks, Z.bruecke, Z.obs]);
  if (gebaut.decks !== dk) {
    gebaut.decks = dk;
    DL.hidden = !Z.decks.length;
    DL.replaceChildren(
      ...Z.decks.map((d) =>
        $(
          'li',
          {},
          $(
            'span',
            { class: 'wer' },
            $('b', { text: d.name }),
            punkt(d.da, d.da ? 'verbunden' : 'gerade aus'),
            $('br'),
            $('span', { class: 'klein', text: 'geladen am ' + new Date(d.seit).toLocaleDateString('de-DE') + ' um ' + zeit(d.seit) }),
          ),
          knopf('Trennen', () => confirm('Dieses Stream Deck geht dann nicht mehr. Trennen?') && tu('deckweg', { id: d.id }), 'leise'),
        ),
      ),
    );
  }
  if (gebaut.ein === k) return;
  gebaut.ein = k;
  nurToffel.hidden = nurToffelLinks.hidden = nurToffelNeu.hidden = !Z.steuerlink;
  kiTeil.hidden = !Z.steuerlink || Z.mein; // der Einmal-Code gilt nur für Toffels Bereich
  for (const v in EL) EL[v].value = Z.obslinks ? Z.obslinks[v] : '';
  const b = Z.bruecke;
  E1.className = 'stand ' + (b.da ? 'erlaubt' : 'wartet');
  E1.textContent = b.da ? 'verbunden' : 'nicht verbunden';
  // Sagen, was los ist und was zu tun ist
  E2.textContent =
    {
      passwort:
        'Das OBS-Passwort stimmt nicht mehr. Hast du es in OBS geändert? Dann Doppelklick auf die Datei, neues Passwort eintragen und noch mal „In OBS einbauen“.',
      ohne: 'Dein OBS hat kein WebSocket-Passwort. Schalte es in OBS unter Werkzeuge → WebSocket-Servereinstellungen ein („Authentifizierung aktivieren“), danach die Datei noch mal einbauen.',
      leinwand:
        'Deine Leinwand in OBS ist nicht 16:9. Die Bars passen nur auf 16:9, zum Beispiel 1920 x 1080 (OBS: Einstellungen → Video → Basisauflösung).',
      weg: 'Die Datei läuft in OBS, erreicht aber den WebSocket-Server nicht. Ist er in OBS unter Werkzeuge → WebSocket-Servereinstellungen an, mit Port 4455?',
    }[b.lage] ||
    (b.da
      ? ''
      : Z.obs.aufzug
        ? 'In OBS liegt nur der einfache Link. Zum Verschieben brauchst du die Datei.'
        : 'Schon eingebaut, aber hier steht „fehlt“? Dann ist OBS zu, oder die Datei wurde verschoben oder gelöscht. Öffne sie dort, wo sie jetzt liegt, und bau noch mal ein.');
  E2.hidden = !E2.textContent;
  E4.hidden = !b.alteDatei;
  E3.replaceChildren(
    ...[
      ['bar', 'Bar'],
      ['hinten', 'Hinten'],
      ['spiel', 'Gameplay'],
      ['aufzug', 'Aufzug'],
    ].map(([v, n]) => punkt(Z.obs[v], n + (Z.obs[v] ? ' da' : ' fehlt'))),
  );
}
function zusatz() {
  zufallMalen();
  barMalen();
  toffelMalen();
  einblendungenMalen();
}
