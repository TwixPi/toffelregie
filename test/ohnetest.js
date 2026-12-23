// Prüft einen frischen Server ohne Material, ohne Helfer und ohne Twitch-Anmeldung, dazu falsche Einstellungen. Aufruf: node test/ohnetest.js [app-ordner]
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), zlib = require('zlib'), { spawnSync } = require('child_process');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '../app')), D = fs.mkdtempSync(path.join(os.tmpdir(), 'ohne-'));
let gut = 0, bad = 0;
const ok = (n, x) => { x ? gut++ : bad++; console.log(x ? 'OK  ' : 'FEHLER', n); };
const GUT = { ADRESSE: 'https://regie.test', BUEHNE: 'https://buehne.test', KANAL: 'streamer', BESITZER: '1001', DATEN: D + '/x', PORT: '8776', CHAT: '0' };
const start = (e) => { const r = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(APP + '/einstellungen.js')});console.log('laeuft')`], { env: { PATH: process.env.PATH, ...GUT, ...e }, encoding: 'utf8' }); return r.stdout.includes('laeuft') ? '' : r.stderr; };
ok('richtige Einstellungen gehen', start({}) === '');
for (const [n, e] of [['ADRESSE', { ADRESSE: '' }], ['ADRESSE', { ADRESSE: 'http://regie.test' }], ['BUEHNE', { BUEHNE: 'https://regie.test' }], ['KANAL', { KANAL: '' }], ['BESITZER', { BESITZER: 'streamer' }], ['HELFER', { HELFER: 'meinmod' }]]) ok('falsche Einstellung wird benannt: ' + JSON.stringify(e), start(e).includes('- ' + n + ':'));
Object.assign(process.env, { LOKAL: '1', PORT: '8775', CHAT: '0', KANAL: 'streamer', BESITZER: '1001', DATEN: D + '/daten', MATERIAL: D + '/gibtsnicht' });
for (const n of ['HELFER', 'IP_KOPF', 'BETREIBER', 'QUELLE', 'TWITCH_ID', 'TWITCH_GEHEIMNIS']) delete process.env[n];
const S = require(APP + '/server.js'), Z = S.stand(), B = 'http://localhost:8775';
const q = (p, o = {}) => new Promise((g, f) => { const r = http.request(B + p, { method: o.b === undefined ? 'GET' : 'POST', headers: { ...(o.b === undefined ? {} : { Origin: B }), ...(o.c ? { Cookie: o.c } : {}), ...o.h } }, (a) => { const t = []; a.on('data', (d) => t.push(d)); a.on('end', () => { const b = Buffer.concat(t); g({ s: a.statusCode, h: a.headers, b, t: b.toString() }); }); }); r.on('error', f); r.end(o.b); });
const keks = (r) => (r.h['set-cookie'] || []).map((x) => x.split(';')[0]).find((x) => x.startsWith('regie='));
(async () => {
  await new Promise((r) => setTimeout(r, 200));
  const l = Object.values(Z.kulissen);
  ok('ohne Bars gibt es die Beispielbar, und sie ist gewählt', l.length === 1 && l[0].name === 'Beispielbar' && Object.keys(Z.kulissen)[0] === Z.kulisse && l[0].bildschirm.b === 1120);
  ok('nur der Streamer ist eingetragen', Object.keys(Z.leute).join() === '1001' && Z.leute['1001'].name === 'streamer');
  let bilder = true;
  for (const n of ['bar', 'spiel', 'schacht', 'tor-breit-l', 'tor-breit-r', 'tor-hoch-l', 'tor-hoch-r']) { const r = await q(`/a/${n}.webp`); bilder &&= r.s === 200 && r.h['content-type'] === 'image/svg+xml' && r.t.startsWith('<svg'); }
  ok('fehlende Bilder kommen als Zeichnung', bilder);
  ok('fehlende Schrift stört nicht', (await q('/a/schmal.woff2')).s === 303);
  const si = await q('/sicherheit'), co = await q('/code');
  ok('Seiten ohne Betreiber und Cloudflare stimmen', si.s === 200 && co.s === 200 && !/undefined|Cloudflare|\$\{/.test(si.t) && !/undefined|GitHub|\$\{/.test(co.t));
  ok('der Urheber steht auf jeder offenen Seite', [si, co, await q('/')].every((r) => r.t.includes('Code und Szenenwechsler von TwixPi')));
  ok('ohne Twitch-App kommt eine klare Meldung', (await q('/anmelden')).s === 503);
  // Erstes Passwort, so wie es in der Anleitung steht
  const pw = /Neues Passwort: (\S+)/.exec(spawnSync(process.execPath, [APP + '/passwort.js'], { env: process.env, encoding: 'utf8' }).stdout)[1], login = (p, h) => q('/passwort', { b: 'passwort=' + p, h });
  const T = keks(await login(pw)); ok('Passwort aus passwort.js gilt', !!T && (await q('/', { c: T })).t.includes('id="app"') && !fs.readFileSync(D + '/daten/passwort.json', 'utf8').includes(pw));
  let zu = 0; for (let i = 0; i < 10; i++) zu += (await login('falsch', { 'cf-connecting-ip': '9.9.9.' + i, 'x-forwarded-for': '8.8.8.' + i })).s === 429;
  ok('ohne IP_KOPF hilft ein erfundener Absender nicht gegen die Bremse', zu >= 2);
  const p = await q('/deck/plugin', { c: T, b: '' }), i = p.b.indexOf('imgs/regie@2x.png'), k = p.b.lastIndexOf(Buffer.from([0x50, 0x4b, 3, 4]), i), a = k + 30 + p.b.readUInt16LE(k + 26), bild = zlib.inflateRawSync(p.b.subarray(a, a + p.b.readUInt32LE(k + 18)));
  ok('Stream-Deck-Plugin bekommt gezeichnete Symbole', p.s === 200 && bild.subarray(1, 4).toString() === 'PNG' && bild.readUInt32BE(16) === 144);
  console.log(gut, 'gut,', bad, 'schlecht'); fs.rmSync(D, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ABBRUCH', e); process.exit(2); });
