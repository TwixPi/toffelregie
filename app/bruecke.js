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
      kameraStell();
      melde();
    }
  });
  setInterval(melde, 5000);
  bitte('bereit');

  // Was der Aufzug (fahrt.js) braucht
  window.obsProgramm = () => (da ? frage_('programm') : Promise.resolve(null)); // 'bar', 'spiel' oder ''
  // Ist nur die Bar-Ansicht eingebaut? Ältere Dateien sagen dazu nichts, die hatten immer beides
  window.obsNurBar = () => da && lage.mitspiel === false;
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
  // Hochkant (Beta): Plätze auf der zweiten Leinwand. Nur schicken, wenn sich etwas ändert, sonst ließe sich dort nichts von Hand schieben.
  // Wechselt die Bar und die Hochkant-Quelle fährt mit dem Aufzug, wartet das Umstellen, bis der Vorhang zu ist und sie Bescheid gibt
  let hoch = { hochplan: [] },
    hochweg = '',
    hochbar = null,
    wartet = 0;
  function hochStell() {
    if (!da || !lage.hoch) return void (hochweg = '');
    const j = JSON.stringify(hoch.hochplan);
    if (!steuere || j === hochweg || Date.now() < wartet) return;
    hochweg = j;
    bitte('stell', { ort: 'hoch', boxen: hoch.hochplan });
  }
  window.brueckeHoch = async (s) => {
    if (!Array.isArray(s.hochplan)) return;
    const id = s.hochbar ? s.hochbar.id : '',
      neu = hochbar !== null && id !== hochbar;
    hoch = s;
    hochbar = id;
    if (neu && da && lage.hoch) {
      wartet = Date.now() + 15000;
      if (!(await window.hochFaehrt())) wartet = 0;
      else setTimeout(hochStell, 15100); // meldet sie sich nie wieder, dann eben so
    }
    hochStell();
  };
  // Virtuelle Kamera (Beta): In jedem OBS mit der Szene „Regie Kamera“ stellen, nicht nur in dem, das gerade steuert. Nur bei einer Änderung, sonst ließe sich dort nichts von Hand schieben
  let kamera = '',
    kameraweg = '';
  function kameraStell() {
    if (!da || !lage.kamera) return void (kameraweg = '');
    if (!kamera || kamera === kameraweg) return;
    kameraweg = kamera;
    bitte('kamera', { art: kamera });
  }
  window.brueckeKamera = (art) => {
    kamera = art || '';
    kameraStell();
  };
  window.hochPlatz = () => {
    wartet = 0;
    hochweg = '';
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
