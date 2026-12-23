// Baut die Dateien für die Tests selbst: gute, kaputte und böse ZIPs, dazu einen kleinen Material-Ordner. Darum liegen hier keine Binärdateien.
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
// Teile: [Name, Inhalt] oder [Name, fertig gepackt, behauptete Größe]
function zip(l, packen = true) {
  const t = [],
    v = [];
  let o = 0;
  for (const [name, inhalt, gross] of l) {
    const n = Buffer.from(name),
      b = Buffer.from(inhalt),
      d = gross || !packen ? b : zlib.deflateRawSync(b),
      k = Buffer.alloc(30),
      z = Buffer.alloc(46);
    k.writeUInt32LE(0x04034b50, 0);
    k.writeUInt16LE(20, 4);
    k.writeUInt16LE(0x800, 6);
    k.writeUInt16LE(packen ? 8 : 0, 8);
    k.writeUInt32LE(d.length, 18);
    k.writeUInt32LE(gross || b.length, 22);
    k.writeUInt16LE(n.length, 26);
    z.writeUInt32LE(0x02014b50, 0);
    z.writeUInt16LE(20, 4);
    k.copy(z, 6, 4, 28);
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
const BAR = `<!doctype html><html><head><meta charset=utf-8><title>Testbar</title><style>body{margin:0;background:#123}</style></head><body><canvas id=c width=1920 height=1080></canvas>
<script>const k=c.getContext('2d');function m(t){k.fillStyle='#0aa3a3';k.fillRect(0,0,1920,1080);k.fillStyle='#fff';k.fillText('Testbar '+(t/1000|0),90,180);requestAnimationFrame(m)}requestAnimationFrame(m)</script></body></html>`;
// Entpackt 160 MB Nullen, gepackt 160 KB: So etwas muss der Server ablehnen, ohne es zu entpacken
const mb = zlib.deflateRawSync(Buffer.alloc(1048576), { finishFlush: zlib.constants.Z_SYNC_FLUSH }),
  bombe = Buffer.concat([...Array(160).fill(mb), zlib.deflateRawSync('')]);

const Z = {
  'gut.zip': zip([['Meine Bar/index.html', BAR], ['Meine Bar/bilder/punkt.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'], ['__MACOSX/x', 'x'], ['Meine Bar/.DS_Store', 'x']]),
  'boese.zip': zip([['../../../server.js', 'kaputt'], ['/etc/x.html', 'x'], ['a/../../b.html', 'x'], ['index.html', BAR]]),
  'leer.zip': zip([['liesmich.exe', 'x']]),
  'bombe.zip': zip([['index.html', bombe, 160 * 1048576]]),
  'luegt.zip': zip([['index.html', bombe, 1000]]),
};
// Ein Material-Ordner wie der echte, nur winzig: zwei feste Bars und drei als ZIP
Z.material = (ort) => {
  const bars = path.join(ort, 'bars');
  fs.mkdirSync(bars, { recursive: true });
  const alerts = { x: 760, y: 50, b: 640, h: 285 };
  fs.writeFileSync(
    path.join(bars, 'feste.json'),
    JSON.stringify({ weihnacht: { name: 'Weihnachtsbar', datei: 'weihnachtsbar', alerts }, silvester: { name: 'Silvesterbar', datei: 'silvesterbar', alerts } }),
  );
  for (const n of ['weihnachtsbar', 'silvesterbar']) for (const e of ['vorne', 'hinten']) fs.writeFileSync(path.join(bars, `${n}-${e}.html`), BAR + ' '.repeat(2e6));
  // Hochkant: Weihnachten eine Ansicht, Silvester zwei, eine ohne Dateien (die darf nicht auftauchen), eine für ein mitgeliefertes ZIP
  fs.mkdirSync(path.join(bars, 'hoch'), { recursive: true });
  const hoch = { bildschirm: { x: 40, y: 718, b: 1000, h: 562 }, avatar: { x: 143, y: 354, b: 181, h: 286 }, alerts: { x: 490, y: 130, b: 560, h: 340 } },
    hfuer = { weihnacht: 'weihnacht', silvester: 'silvester', 'silvester-vorn': 'silvester', fehlt: 'weihnacht', halloween: 'halloween.zip' };
  fs.writeFileSync(path.join(bars, 'hoch.json'), JSON.stringify(Object.fromEntries(Object.entries(hfuer).map(([k, fuer]) => [k, { fuer, name: 'Ansicht ' + k, ...hoch }]))));
  for (const k in hfuer) if (k !== 'fehlt') for (const e of ['vorne', 'hinten']) fs.writeFileSync(path.join(bars, 'hoch', `${k}-${e}.html`), BAR);
  for (const [datei, name, mehr] of [
    ['eins', 'Bar eins', {}],
    ['zwei', 'Bar zwei', {}],
    ['halloween', 'Halloween-Bar', { umriss: 'M0 0L500 0L500 600L0 600Z', davor: 'M700 240L720 240L720 260Z', zufall: false }],
  ])
    fs.writeFileSync(
      path.join(bars, datei + '.zip'),
      zip([
        ['index.html', BAR],
        ['plaetze.json', JSON.stringify({ name, avatar: { x: 288, y: 316, b: 210 }, bildschirm: { x: 617, y: 230, b: 893, h: 502 }, tafel: { x: 1583, y: 259, b: 274, h: 384 }, fenster: [[0, 0], [586, 0], [586, 636], [0, 636]], ...mehr })],
      ]),
    );
  return ort;
};
module.exports = Z;
