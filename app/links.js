// Eigener Link je Szene (für Chefs) und der Umschalter für die virtuelle Kamera (Beta).
// Neue Bars tauchen hier von selbst auf, der Server rechnet ihren Link aus der Kennung aus.
const lListe = $('ul', { class: 'liste leute' }),
  lTeil = $(
    'select',
    { id: 'l-teil' },
    $('option', { value: '', text: 'Ganze Szene, ein Link' }),
    $('option', { value: '/vorne', text: 'Nur die vordere Ebene (über dem Avatar)' }),
    $('option', { value: '/hinten', text: 'Nur die hintere Ebene (unter dem Avatar)' }),
  );
const szenenlink = (l) => l.replace('#', lTeil.value + '#'),
  linkKopieren = (name, l) => kopiere(szenenlink(l), `Link für „${name}“ kopiert`);
S.obs.children[0].after(
  $(
    'section',
    { class: 'feld' },
    $('h2', { text: 'Jede Szene mit eigenem Link' }),
    $('p', {
      class: 'ab',
      text: 'Ein Link zeigt immer genau diese eine Szene, egal welche Bar gerade läuft. In OBS als Browserquelle einfügen, breit mit 1920 x 1080, hochkant mit 1080 x 1920. Kommt eine neue Bar dazu, steht ihr Link sofort mit hier.',
    }),
    $('div', { class: 'ab' }, $('label', { for: 'l-teil', text: 'Was soll der Link zeigen?' }), lTeil),
    lListe,
    $('p', {
      class: 'klein ab',
      text: 'Der Bildschirm in der Bar ist durchsichtig: Leg dein Spielbild darunter. Soll dein Avatar hinter der Theke stehen, nimm zwei Quellen, hintere Ebene unter ihm und vordere über ihm. Wer einen Link hat, sieht nur die Szene, sonst nichts. „Neuer Link“ macht den alten sofort ungültig.',
    }),
  ),
);
function linksMalen() {
  const k = JSON.stringify(Z.szenenlinks);
  if (gebaut.links === k) return;
  gebaut.links = k;
  const stueck = (id, name, art, link) =>
    $(
      'div',
      { class: 'zeile' },
      $('span', { class: 'klein', style: 'flex:1 1 150px', text: art }),
      knopf('Link kopieren', () => linkKopieren(name, link)),
      knopf('Neuer Link', () => confirm(`Der jetzige Link für „${name}“ zeigt dann nichts mehr. Neuen machen?`) && tu('szenenlink', { id }), 'leise'),
    );
  lListe.replaceChildren(
    ...Z.szenenlinks.map((s) =>
      $(
        'li',
        { style: 'display:block' },
        $('b', { text: s.name }),
        stueck(s.id, s.name, 'Breit', s.link),
        ...s.hoch.map((h) => stueck(h.id, `${s.name}, hochkant`, 'Hochkant' + (s.hoch.length > 1 ? ', ' + h.name : ''), h.link)),
      ),
    ),
  );
}

// ---------- Virtuelle Kamera (Beta)
const KART = [
    ['breit', 'Nur breit'],
    ['hoch', 'Nur hochkant'],
    ['beides', 'Beides'],
  ],
  kKnoepfe = $(
    'div',
    { class: 'zeile ab' },
    ...KART.map(([art, n]) => {
      const b = knopf(n, () => tu('kamera', { art }));
      b.dataset.art = art;
      return b;
    }),
  ),
  kFeld = $(
    'section',
    { class: 'feld', hidden: true },
    $('h2', { text: 'Virtuelle Kamera (Beta)' }),
    kKnoepfe,
    $('p', { class: 'klein ab', text: 'Schaltet die Szene „Regie Kamera“ in OBS um. Der Stream ändert sich dadurch nicht.' }),
  );
rechts.append(kFeld);
function kameraMalen() {
  kFeld.hidden = !Z.ich.chef || !Z.bruecke.kamera;
  for (const b of kKnoepfe.children) b.setAttribute('aria-pressed', b.dataset.art === Z.kamera);
}
