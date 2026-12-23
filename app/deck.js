// Stream Deck: eigener Zugang je Plugin. Darf Bars wechseln, archivieren und den Platz merken, sonst nichts. Den Schlüssel bekommt das Plugin beim Herunterladen mit.
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib'),
  { crc, deckbilder } = require('./ersatz.js'),
  ORT = path.join(__dirname, 'deck'),
  NAME = 'dev.twixpi.toffelregie.sdPlugin';
function zip(l) {
  const t = [],
    v = [];
  let o = 0;
  for (const [name, b] of l) {
    const n = Buffer.from(name),
      d = zlib.deflateRawSync(b),
      k = Buffer.alloc(30),
      z = Buffer.alloc(46),
      c = crc(b);
    k.writeUInt32LE(0x04034b50, 0);
    k.writeUInt16LE(20, 4);
    k.writeUInt16LE(0x800, 6);
    k.writeUInt16LE(8, 8);
    k.writeUInt16LE(0x5d97, 12);
    k.writeUInt32LE(c, 14);
    k.writeUInt32LE(d.length, 18);
    k.writeUInt32LE(b.length, 22);
    k.writeUInt16LE(n.length, 26);
    z.writeUInt32LE(0x02014b50, 0);
    z.writeUInt16LE(20, 4);
    z.writeUInt16LE(20, 6);
    k.copy(z, 8, 6, 28);
    z.writeUInt32LE(o, 42);
    t.push(k, n, d);
    v.push(z, n);
    o += 30 + n.length + d.length;
  }
  const vb = Buffer.concat(v),
    e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(l.length, 8);
  e.writeUInt16LE(l.length, 10);
  e.writeUInt32LE(vb.length, 12);
  e.writeUInt32LE(o, 16);
  return Buffer.concat([...t, vb, e]);
}
function dateien(d, p = '') {
  return fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? dateien(path.join(d, e.name), p + e.name + '/') : [[p + e.name, fs.readFileSync(path.join(d, e.name))]],
    );
}
module.exports = {
  // Fertiges Plugin mit Adresse und Schlüssel. Jede Ausgabe hat eine höhere Nummer, sonst nimmt Stream Deck sie nicht als neu an
  // bilder: Ordner mit den Symbolen. Was dort fehlt, wird gezeichnet
  paket(adresse, schluessel, nr, bilder) {
    const l = dateien(path.join(ORT, NAME)).map(([n, b]) => [
      NAME + '/' + n,
      n === 'manifest.json' ? Buffer.from(b.toString().replace(/"Version": "1\.0\.0\.0"/, `"Version": "1.0.0.${nr}"`).replace('https://regie.example', adresse)) : b,
    ]);
    const imgs = deckbilder().map(([n, b]) => {
      const f = path.join(bilder, n);
      return [NAME + '/imgs/' + n, fs.existsSync(f) ? fs.readFileSync(f) : b];
    });
    return zip([...l, ...imgs, [NAME + '/bin/zugang.json', Buffer.from(JSON.stringify({ adresse, schluessel }))]]);
  },
};
