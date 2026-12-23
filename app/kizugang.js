// Einrichten durch Toffels KI: Erklärung, Werkzeuge für seinen PC und ein Einmal-Code statt des echten Schlüssels.
// Den Code kann nur Toffel selbst machen. Er gilt 30 Minuten und einmal. Eingelöst wird er vom Skript regie.ps1, das den Regie-Link verschlüsselt auf dem PC ablegt und nie anzeigt
const fs = require('fs'),
  path = require('path'),
  c = require('crypto');
const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  DAUER = 30 * 60000,
  hash = (s) => c.createHash('sha256').update(s).digest();
module.exports = ({ basis, kanal, link, lage, notiere }) => {
  const lies = (n) => fs.readFileSync(path.join(__dirname, 'ki', n), 'utf8').replaceAll('https://regie.example', basis).replaceAll('{{ADRESSE}}', basis).replaceAll('{{KANAL}}', kanal),
    ERKLAERUNG = lies('erklaerung.md'),
    SKRIPT = '\ufeff' + lies('regie.ps1').replace(/\r?\n/g, '\r\n'); // Das alte PowerShell liest Umlaute nur mit dieser Kennung am Anfang richtig
  let offen = null; // {hash, bis}
  return {
    ERKLAERUNG,
    SKRIPT,
    neu() {
      const t = Array.from({ length: 12 }, () => ZEICHEN[c.randomInt(ZEICHEN.length)]).join('');
      offen = { hash: hash(t), bis: Date.now() + DAUER };
      return t.replace(/(.{4})(?=.)/g, '$1-');
    },
    einloesen(t) {
      const h = hash(String(t).toUpperCase().replace(/[^A-Z0-9]/g, '')),
        o = offen;
      if (!o || Date.now() > o.bis || !c.timingSafeEqual(h, o.hash)) return null;
      offen = null;
      notiere('Deine KI', 'Einmal-Code zum Einrichten eingelöst');
      return { link: link() };
    },
    weg: () => (offen = null),
    lage,
  };
};
