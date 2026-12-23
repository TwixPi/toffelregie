// Eigener Bereich für das OBS eines Chefs: eigene Bar-Auswahl, eigene Plätze, eigene Schlüssel. Nichts davon wirkt auf das OBS des Streamers.
// Am Anfang ist er eine Kopie. Leute, Anmeldungen, Protokoll, Stream Decks und der KI-Schlüssel gehören nicht dazu, die gibt es nur einmal.
const fs = require('fs'),
  path = require('path');
const MIT = [
  'ansichten', 'aussehen', 'kulisse', 'kulissen', 'mitgeliefert', 'boxen', 'hochplatz', 'hochwahl', 'frei', 'avatarbezug', 'zufall', 'archiv', 'kamera', 'kamerada',
]; // prettier-ignore
module.exports = (daten) => {
  const ORT = path.join(daten, 'eigene'),
    ort = (uid) => {
      if (!/^\d{1,20}$/.test(uid)) throw Error('Kennung passt nicht');
      return path.join(ORT, uid);
    };
  return {
    ort,
    alle: () => (fs.existsSync(ORT) ? fs.readdirSync(ORT).filter((n) => /^\d{1,20}$/.test(n) && fs.existsSync(path.join(ORT, n, 'stand.json'))) : []),
    // Erst alles kopieren, dann mit einem Schritt an seinen Platz: So bleibt nie ein halber Bereich liegen
    anlegen(uid, Z) {
      const ziel = ort(uid),
        neu = ziel + '.neu';
      fs.rmSync(neu, { recursive: true, force: true });
      fs.mkdirSync(neu, { recursive: true });
      for (const k of Object.values(Z.kulissen)) fs.cpSync(path.join(daten, 'szenen', k.ordner), path.join(neu, 'szenen', k.ordner), { recursive: true });
      fs.writeFileSync(path.join(neu, 'stand.json'), JSON.stringify(Object.fromEntries(MIT.map((n) => [n, Z[n]]))), { mode: 0o600 });
      fs.renameSync(neu, ziel);
      return ziel;
    },
  };
};
