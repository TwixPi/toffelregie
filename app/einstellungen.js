// Alles, was von Server zu Server verschieden ist. Steht nie im Code, sondern in Umgebungswerten (Vorlage: .env.beispiel).
// Fehlt etwas Wichtiges, startet der Server nicht und sagt, was fehlt. Lieber stehen als falsch laufen.
const path = require('path');
const E = process.env,
  LOKAL = E.LOKAL === '1', // nur zum Ausprobieren und für Tests: hört nur auf diesem PC, Anmelden ohne Twitch
  PORT = +E.PORT || 8080,
  wert = (n) => (E[n] || '').trim(),
  fehlt = [];

function adresse(n) {
  let u;
  try {
    u = new URL(wert(n));
  } catch {}
  if (u && u.protocol === 'https:' && u.pathname === '/' && !u.search && !u.hash && !u.username) return u.origin;
  fehlt.push(`${n}: eine Adresse mit https://, ohne etwas dahinter`);
  return 'https://fehlt.example';
}
const BASIS = LOKAL ? 'http://localhost:' + PORT : adresse('ADRESSE'),
  // Eigene Adresse für die animierten Bars: Deren Code kommt so weder an die Anmeldung noch ans Dashboard
  BUEHNE = LOKAL ? 'http://127.0.0.1:' + PORT : adresse('BUEHNE');
if (!fehlt.length && new URL(BASIS).host === new URL(BUEHNE).host) fehlt.push('BUEHNE: muss eine andere Adresse sein als ADRESSE, sonst sind die Bars nicht eingesperrt');

const KANAL = wert('KANAL').toLowerCase(),
  BESITZER = wert('BESITZER'),
  [, HELFER = '', HELFERNAME = ''] = /^(\d+)(?::(\w{1,30}))?$/.exec(wert('HELFER')) || [];
if (!/^\w{2,30}$/.test(KANAL)) fehlt.push('KANAL: der Twitch-Name des Streamers');
if (!/^\d{1,15}$/.test(BESITZER)) fehlt.push('BESITZER: die Twitch-Kennung des Streamers, eine Zahl');
if (wert('HELFER') && !HELFER) fehlt.push('HELFER: Kennung:Name, zum Beispiel 12345:meinmod');
if (fehlt.length) {
  console.error('Die Regie startet nicht. In den Einstellungen (.env) stimmt etwas nicht:\n- ' + fehlt.join('\n- '));
  process.exit(1);
}
module.exports = {
  LOKAL,
  PORT,
  BASIS,
  BUEHNE,
  KANAL,
  BESITZER, // der Streamer, kann niemand aussperren
  HELFER, // wird nur beim allerersten Start als Chef eingetragen und lässt sich wie jeder andere sperren
  HELFERNAME,
  BETREIBER: wert('BETREIBER'), // Name auf der Seite „Was darf die Regie?“
  QUELLE: /^https:\/\/[\w./-]+$/.test(wert('QUELLE')) ? wert('QUELLE') : '', // wo dieser Code öffentlich liegt
  CID: wert('TWITCH_ID'),
  GEHEIM: wert('TWITCH_GEHEIMNIS'),
  // Nur setzen, wenn ein Proxy davor steht, der diesen Kopf selbst schreibt. Sonst könnte sich jeder als jemand anderes ausgeben
  IPKOPF: wert('IP_KOPF').toLowerCase(),
  DATEN: E.DATEN || path.join(__dirname, '../daten'),
  MATERIAL: E.MATERIAL || path.join(__dirname, '../material'), // Bilder, Schriften und Bars, darf fehlen
};
