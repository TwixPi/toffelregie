// Einfache Grafiken aus Code. Sie springen ein, wenn im Material-Ordner keine liegen: So läuft die Regie auch ganz ohne Bilder.
const zlib = require('zlib');
const svg = (b, h, k) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}" viewBox="0 0 ${b} ${h}">${k}</svg>`);
const reihe = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// Die Mauer ist 745 hoch und muss oben und unten zusammenpassen, sie läuft endlos durch
const schacht = svg(
  1920,
  745,
  `<rect width="1920" height="745" fill="#25211f"/>` +
    reihe(10, (y) => reihe(14, (x) => `<rect x="${x * 150 - (y % 2) * 75 + 3}" y="${y * 74.5 + 3}" width="144" height="68.5" fill="#${['2f2a27', '332d29', '2b2724'][(x * 5 + y * 3) % 3]}"/>`)) +
    [560, 1330].map((x) => `<rect x="${x}" width="30" height="745" fill="#4b4f55"/><rect x="${x + 10}" width="6" height="745" fill="#7a8088"/>`).join('') +
    [250, 1670].map((x) => `<rect x="${x - 60}" y="340" width="120" height="60" fill="#ffcf7a" opacity=".12"/><rect x="${x - 14}" y="350" width="28" height="40" rx="8" fill="#ffd98f"/>`).join(''),
);
// Ein Torflügel: Stahlplatte mit Gitterfenster und Warnstreifen. Rechts ist derselbe gespiegelt
const tor = (b, h, rechts) => {
  const f = { x: b * 0.3, y: h * 0.14, b: b * 0.58, h: h * (h > b * 2 ? 0.34 : 0.44) },
    y = f.y + f.h + h * 0.05;
  return svg(
    b,
    h,
    `<defs><pattern id="w" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="60" height="60" fill="#17181b"/><rect width="30" height="60" fill="#e8b419"/></pattern></defs>` +
      `<g${rechts ? ` transform="translate(${b} 0) scale(-1 1)"` : ''}><path fill-rule="evenodd" fill="#7c2f28" d="M0 0H${b}V${h}H0ZM${f.x} ${f.y}h${f.b}v${f.h}h${-f.b}Z"/>` +
      `<rect x="${f.x}" y="${f.y}" width="${f.b}" height="${f.h}" fill="none" stroke="#5f231d" stroke-width="14"/>` +
      reihe(5, (i) => `<rect x="${f.x + ((i + 1) * f.b) / 6 - 5}" y="${f.y}" width="10" height="${f.h}" fill="#4a1d18"/>`) +
      `<rect y="${y}" width="${b}" height="${h * 0.05}" fill="url(#w)"/><rect x="${b - 26}" width="26" height="${h}" fill="#3a3f46"/>` +
      reihe(12, (i) => `<circle cx="${b - 13}" cy="${(i + 0.5) * (h / 12)}" r="6" fill="#8a919b"/>`) +
      `</g>`,
  );
};
const bar = svg(
  1280,
  720,
  `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#1c2144"/><stop offset="1" stop-color="#6a3a52"/></linearGradient></defs><rect width="1280" height="720" fill="url(#g)"/>` +
    `<rect y="430" width="1280" height="290" fill="#2b1a14"/><rect y="420" width="350" height="300" fill="#6b3d22"/><rect y="410" width="360" height="22" fill="#a4632f"/>` +
    `<rect x="350" y="236" width="762" height="436" fill="#0b0c10" stroke="#a4632f" stroke-width="12"/>`,
);
const spiel = svg(
  1280,
  720,
  `<rect width="1280" height="720" fill="#7fb6d9"/><path d="M0 460L260 250L480 430L760 200L1280 470V720H0Z" fill="#5a8f6b"/><path d="M0 560Q640 460 1280 580V720H0Z" fill="#3f6b45"/>`,
);

// ---------- Symbole fürs Stream Deck, das PNG verlangt. Jede Zeile sind 8 Punkte
const MUSTER = {
  regie: '003c7e7e7e7e3c00',
  bar: '00ff818181ff1800',
  wechsler: '20407e4204fe0408',
  merken: '3c66427e3c181800',
  archiv: 'ff81ff4242625a7e',
  zurueck: '10307eff7e301000',
};
Object.assign(MUSTER, { leiste: MUSTER.regie, plugin: MUSTER.regie });
const T = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function png(muster, n, grund) {
  const p = Buffer.from(muster, 'hex'),
    z = Buffer.alloc((n * 4 + 1) * n),
    rand = grund ? 0.22 : 0.05;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const px = Math.floor(((x / n - rand) / (1 - 2 * rand)) * 8),
        py = Math.floor(((y / n - rand) / (1 - 2 * rand)) * 8),
        an = px >= 0 && px < 8 && py >= 0 && py < 8 && (p[py] >> (7 - px)) & 1;
      z.set(an ? [255, 255, 255, 255] : grund ? [124, 47, 40, 255] : [0, 0, 0, 0], y * (n * 4 + 1) + 1 + x * 4);
    }
  const teil = (name, d) => {
    const k = Buffer.concat([Buffer.from(name), d]),
      l = Buffer.alloc(4),
      c = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    c.writeUInt32BE(crc(k));
    return Buffer.concat([l, k, c]);
  };
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(n, 0);
  kopf.writeUInt32BE(n, 4);
  kopf.set([8, 6], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), teil('IHDR', kopf), teil('IDAT', zlib.deflateSync(z)), teil('IEND', Buffer.alloc(0))]);
}
const DECK = {};
for (const n of ['regie', 'bar', 'wechsler', 'merken', 'archiv', 'zurueck']) Object.assign(DECK, { [n]: [72, true], [n + '-liste']: [20, false] });
Object.assign(DECK, { leiste: [28, false], plugin: [256, true] });
const deckbilder = () =>
  Object.entries(DECK).flatMap(([n, [g, grund]]) => {
    const m = MUSTER[n.replace('-liste', '')];
    return [
      [n + '.png', png(m, g, grund)],
      [n + '@2x.png', png(m, g * 2, grund)],
    ];
  });

module.exports = { bilder: { 'schacht.webp': schacht, 'tor-breit-l.webp': tor(960, 1080), 'tor-breit-r.webp': tor(960, 1080, true), 'tor-hoch-l.webp': tor(540, 1920), 'tor-hoch-r.webp': tor(540, 1920, true), 'bar.webp': bar, 'spiel.webp': spiel }, deckbilder, crc };
