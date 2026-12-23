// Spielt Stream Deck ohne Stream Deck: startet Regie und Plugin im selben Wegwerf-Container und drückt Tasten. Aufruf: node decktest.js <app-ordner>
const net = require('net'),
  http = require('http'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  c = require('crypto'),
  { spawn } = require('child_process');
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-')),
  APP = path.resolve(process.argv[2]);
Object.assign(process.env, { DATEN: D, PORT: '8774', LOKAL: '1', CHAT: '0', TWITCH_ID: 'x', TWITCH_GEHEIMNIS: 'x', KANAL: 'streamer', BESITZER: '1001', HELFER: '1002:meinmod', MATERIAL: process.env.MATERIAL || require('./zips.js').material(D + '-material') });
const R = require(APP + '/server.js'),
  Z = R.stand(),
  w = (ms) => new Promise((r) => setTimeout(r, ms));
const key = 'deck_' + c.randomBytes(20).toString('hex');
Z.decks.push({ hash: c.createHash('sha256').update(key).digest('hex'), name: 'meinmod', uid: '1002', seit: 1 });
const P = path.join(D, 'p');
fs.cpSync(path.join(APP, 'deck/dev.twixpi.toffelregie.sdPlugin'), P, { recursive: true });
fs.writeFileSync(P + '/bin/zugang.json', JSON.stringify({ adresse: 'http://localhost:8774', schluessel: key }));
const bild = {},
  ereig = [];
let sock;
const s = net
  .createServer((k) => {
    sock = k;
    let b = Buffer.alloc(0),
      da = false;
    k.on('data', (d) => {
      b = Buffer.concat([b, d]);
      if (!da) {
        const i = b.indexOf('\r\n\r\n');
        if (i < 0) return;
        const m = /Sec-WebSocket-Key: (.*)\r/i.exec(b.toString())[1];
        k.write(
          'HTTP/1.1 101 x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
            c
              .createHash('sha1')
              .update(m + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
              .digest('base64') +
            '\r\n\r\n',
        );
        b = b.subarray(i + 4);
        da = true;
      }
      for (;;) {
        if (b.length < 6) return;
        let n = b[1] & 127,
          o = 2;
        if (n === 126) {
          n = b.readUInt16BE(2);
          o = 4;
        } else if (n === 127) {
          n = Number(b.readBigUInt64BE(2));
          o = 10;
        }
        if (b.length < o + 4 + n) return;
        const mk = b.subarray(o, o + 4),
          x = Buffer.from(b.subarray(o + 4, o + 4 + n)).map((v, i) => v ^ mk[i & 3]);
        b = b.subarray(o + 4 + n);
        const j = JSON.parse(x.toString());
        if (j.event === 'setImage') bild[j.context] = decodeURIComponent(j.payload.image.split(/,(.*)/s)[1]);
        else ereig.push(j);
      }
    });
  })
  .listen(4457, async () => {
    const p = spawn(process.execPath, [
      P + '/bin/plugin.js',
      '-port',
      '4457',
      '-pluginUUID',
      'U',
      '-registerEvent',
      'registerPlugin',
      '-info',
      JSON.stringify({ devices: [{ id: 'D', type: 0 }] }),
    ]);
    await w(700);
    const raus = (o) => {
        const d = Buffer.from(JSON.stringify(o)),
          k = d.length < 126 ? Buffer.from([129, d.length]) : Buffer.from([129, 126, d.length >> 8, d.length & 255]);
        sock.write(Buffer.concat([k, d]));
      },
      da = (ctx, a, x) =>
        raus({
          event: 'willAppear',
          context: ctx,
          action: 'dev.twixpi.toffelregie.' + a,
          device: 'D',
          payload: { coordinates: { column: x, row: 0 }, settings: {} },
        }),
      druck = async (ctx, ms = 50) => {
        raus({ event: 'keyDown', context: ctx, device: 'D', payload: {} });
        await w(ms);
        raus({ event: 'keyUp', context: ctx, device: 'D', payload: {} });
        await w(350);
      },
      zeigt = (x) =>
        (bild[x] || '')
          .replace(/<defs>.*<\/defs>/, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
    let bad = 0;
    const ok = (n, x) => {
      if (!x) bad++;
      console.log(x ? 'OK  ' : 'FEHLER', n);
    };
    da('b1', 'bar', 0);
    da('b2', 'bar', 1);
    da('b3', 'bar', 2);
    da('w', 'wechsler', 3);
    da('m', 'merken', 4);
    da('a', 'archiv', 5);
    await w(700);
    ok('Bar-Tasten füllen sich, die letzte wird zum Pfeil: ' + ['b1', 'b2', 'b3'].map(zeigt).join(' | '), /Weihnachtsbar/.test(zeigt('b1')) && /Silvesterbar/.test(zeigt('b2')) && /Seite/.test(zeigt('b3')));
    await druck('b2');
    ok('Bar gewechselt', Z.kulisse === 'silvester');
    await druck('w');
    ok('Nächste Bar', Z.kulisse !== 'silvester');
    ok('ohne OBS sagt „Platz merken“ das auch', /OBS nicht da/.test(zeigt('m')));
    await druck('a');
    const auf = ereig.filter((e) => e.event === 'openUrl').pop();
    ok('Archiv öffnet nur die Webseite, ohne Anmeldung', auf && auf.payload.url === 'http://localhost:8774/#archiv' && !Object.keys(Z.sitzungen).length);
    await druck('b1', 900);
    ok('lange drücken fragt erst', /Archivieren/.test(zeigt('b1')) && !Z.archiv.length);
    await druck('b1');
    ok('dann archiviert', Z.archiv.join() === 'weihnacht');
    Z.leute['1002'].stand = 'gesperrt';
    const vorher = Z.kulisse;
    await druck('w');
    ok('gesperrt: Tasten tun nichts mehr', Z.kulisse === vorher);
    p.kill();
    console.log(bad ? bad + ' schlecht' : 'alles gut');
    for (const x of [D, D + '-material']) fs.rmSync(x, { recursive: true, force: true });
    process.exit(bad ? 1 : 0);
  });
