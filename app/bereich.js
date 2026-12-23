// Umschalter „Toffels OBS / Mein OBS“ für Chefs mit eigenem Bereich. Das Dashboard zeigt und ändert immer nur den einen, der gerade gewählt ist.
const bWaehle = (mein) => {
    if (mein === !!Z.mein) return;
    localStorage.setItem('bereich', mein ? 'mein' : '');
    location.reload();
  },
  bToffel = knopf('', () => bWaehle(false)),
  bMein = knopf('Mein OBS', () => bWaehle(true)),
  bText = $('span', { class: 'klein' }),
  bBand = $('div', { class: 'bereich', hidden: true }, $('div', { class: 'wahl' }, bToffel, bMein), bText),
  bNeu = $(
    'section',
    { class: 'feld', hidden: true },
    $('h2', { text: 'Dein eigenes OBS' }),
    $('p', {
      class: 'ab',
      text: 'Willst du die Bars auch in deinem OBS nutzen oder etwas ausprobieren? Mit einem eigenen Bereich hast du eigene Links, eine eigene Bar-Auswahl und eigene Plätze. Am Anfang ist er eine Kopie von hier, danach ändert nichts mehr etwas beim anderen.',
    }),
    knopf('Eigenen Bereich anlegen', async () => (await tu('meinobs')) && bWaehle(true), 'haupt'),
  );
app.firstChild.after(bBand);
S.obs.prepend(bNeu);
function bereichMalen() {
  bBand.hidden = !Z.meinda;
  bNeu.hidden = !Z.ich.chef || Z.meinda || !!Z.passwort;
  bBand.classList.toggle('mein', !!Z.mein);
  bToffel.textContent = `OBS von ${Z.kanal}`;
  bToffel.setAttribute('aria-pressed', !Z.mein);
  bMein.setAttribute('aria-pressed', !!Z.mein);
  bText.textContent = Z.mein
    ? `Hier änderst du nur dein eigenes OBS. Bei ${Z.kanal} passiert nichts. Stream Deck und KI gehören weiter zu ${Z.kanal}.`
    : `Hier änderst du das OBS von ${Z.kanal}.`;
}
