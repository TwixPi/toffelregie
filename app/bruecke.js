// Der Draht zur Datei auf Toffels PC (toffels-regie-obs.html). Diese Seite hier kann selbst nichts in OBS: Sie kennt kein OBS-Passwort und bittet nur.
// Was erlaubt ist, prüft die Datei. Ohne sie läuft alles weiter, nur verschiebt dann niemand Avatar, Spielbild und Alerts.
if (window.parent !== window && document.body.dataset.ansicht === 'aufzug') {
  let nr = 0,
    da = false,
    steuere = false,
    marke = '',
    lage = null,
    zuletzt = '',
    zeit = 0;
  const offen = new Map();
  const bitte = (tat, d = {}) => parent.postMessage({ regie: 1, tat, ...d }, '*'); // in der Bitte steht nie etwas Geheimes
  const frage_ = (tat, d = {}, ms = 4000) =>
    new Promise((g) => {
      const n = ++nr;
      offen.set(n, g);
      setTimeout(() => offen.delete(n) && g(null), ms);
      bitte(tat, { ...d, nr: n });
    });
  // Weitergeben, wenn sich etwas ändert, und alle 5 Sekunden ein Lebenszeichen, damit der Server eine hängende Verbindung bemerkt
  function melde() {
    if (!steuere || !lage) return;
    const j = JSON.stringify(lage);
    if (j === zuletzt && Date.now() - zeit < 4500) return;
    zuletzt = j;
    zeit = Date.now();
    regieHole('melden', { method: 'POST', body: JSON.stringify({ ...lage, marke }) }).catch(() => (zuletzt = ''));
  }
  addEventListener('message', (e) => {
    const d = e.data;
    if (e.source !== parent || !d || d.regie !== 1) return;
    if (d.re) {
      const g = offen.get(d.re);
      offen.delete(d.re);
      if (g) g(d.wert);
    } else if (d.lage) {
      const alt = lage && lage.art;
      lage = d.lage;
      da = lage.lage === 'da';
      if (lage.art !== alt && window.szeneJetzt) window.szeneJetzt(lage.art);
      hochStell();
      melde();
    }
  });
  setInterval(melde, 5000);
  bitte('bereit');

  // Was der Aufzug (fahrt.js) braucht
  window.obsProgramm = () => (da ? frage_('programm') : Promise.resolve(null)); // 'bar', 'spiel' oder ''
  window.obsStell = async (id) => (da && (await frage_('gibt', { id })) ? (b) => bitte('stell', { ort: 'bar', boxen: [{ ...b, id }] }) : null);
  window.obsRuhig = () => (da ? frage_('ruhig', {}, 4000) : Promise.resolve());
  window.obsVorzeichnen = async (tun) => {
    if (!da) return tun();
    await frage_('vorzeichnen', { an: true });
    try {
      if ((await tun()) !== false) await new Promise((r) => setTimeout(r, 350));
    } finally {
      await frage_('vorzeichnen', { an: false });
    }
  };
  // Hochkant (Beta): Plätze auf der zweiten Leinwand. Nur schicken, wenn sich etwas ändert, sonst ließe sich dort nichts von Hand schieben
  let hochplan = [],
    hochweg = '';
  function hochStell() {
    if (!da || !lage.hoch) return void (hochweg = '');
    const j = JSON.stringify(hochplan);
    if (!steuere || j === hochweg) return;
    hochweg = j;
    bitte('stell', { ort: 'hoch', boxen: hochplan });
  }
  window.brueckeHoch = (l) => {
    if (!Array.isArray(l)) return;
    hochplan = l;
    hochStell();
  };
  // Befehle vom Server: Es gibt nur einen einzigen, „stell diese freigegebenen Quellen dorthin“
  window.brueckeRolle = (d) => {
    steuere = d.steuert;
    marke = d.marke || '';
    zuletzt = '';
    melde();
  };
  window.brueckeTu = async (d) => {
    if (d.tat !== 'stell' || !da) return;
    for (let i = 0; i < 80 && window.unterwegs && window.unterwegs(); i++) await new Promise((r) => setTimeout(r, 100));
    bitte('stell', { ort: d.ort, boxen: d.boxen });
  };
}
