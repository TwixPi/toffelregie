// Macht ein neues Passwort für den Streamer und zeigt es genau einmal. Gespeichert werden nur Salz und Prüfsumme.
// Für den ersten Start und als Notweg, wenn niemand mehr reinkommt. Aufruf auf dem Server: node app/passwort.js
const fs = require('fs'),
  path = require('path'),
  c = require('crypto'),
  D = process.env.DATEN || path.join(__dirname, '../daten'),
  F = path.join(D, 'passwort.json');
const p = Array.from({ length: 5 }, () => Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[c.randomInt(31)]).join('')).join('-'),
  salz = c.randomBytes(12).toString('base64url');
fs.mkdirSync(D, { recursive: true });
fs.writeFileSync(F + '.neu', JSON.stringify({ salz, hash: c.scryptSync(p, salz, 32).toString('hex') }), { mode: 0o600 });
fs.renameSync(F + '.neu', F);
console.log(`Neues Passwort: ${p}\nEs gilt sofort, alle Anmeldungen mit dem alten sind beendet. Am besten gleich unter „Zugriff“ ein eigenes setzen.`);
