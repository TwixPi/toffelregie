// Animierte Bars: nimmt HTML, ZIP, Video oder Bild an, legt alles unter DATEN/szenen/<id>/ ab und liefert es auf einer eigenen Adresse aus,
// damit fremder Code nie an Anmeldung oder Dashboard kommt.
const fs = require('fs'),
  { pipeline } = require('stream'),
  path = require('path'),
  zlib = require('zlib'),
  c = require('crypto');
const MIME = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json',
  txt: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  webm: 'video/webm',
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
};
const MAXBAR = 150 * 1048576,
  MAXTEILE = 400,
  endung = (n) => (/\.([a-z0-9]{2,5})$/i.exec(n) || [])[1]?.toLowerCase() || '';
const sauber = (n) => {
  n = String(n).replace(/\\/g, '/').normalize('NFC');
  const t = n.split('/').filter((x) => x && x !== '.');
  if (
    !t.length ||
    n.startsWith('/') ||
    t.length > 8 ||
    t.some((x) => x === '..' || x.startsWith('.') || x.length > 120 || /[\u0000-\u001f<>:"|?*]/.test(x))
  )
    return null;
  return t.join('/');
};
function zip(b) {
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--)
    if (b.readUInt32LE(i) === 0x06054b50) {
      e = i;
      break;
    }
  if (e < 0) throw 'Das ZIP ist kaputt.';
  const n = b.readUInt16LE(e + 10);
  let p = b.readUInt32LE(e + 16),
    summe = 0;
  const o = [];
  if (n > 4000) throw 'Im ZIP sind zu viele Dateien.';
  for (let i = 0; i < n; i++) {
    if (p + 46 > b.length || b.readUInt32LE(p) !== 0x02014b50) throw 'Das ZIP ist kaputt.';
    const art = b.readUInt16LE(p + 10),
      flag = b.readUInt16LE(p + 8),
      gepackt = b.readUInt32LE(p + 20),
      gross = b.readUInt32LE(p + 24),
      nl = b.readUInt16LE(p + 28),
      xl = b.readUInt16LE(p + 30),
      kl = b.readUInt16LE(p + 32),
      wo = b.readUInt32LE(p + 42),
      name = b.toString(flag & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + nl);
    p += 46 + nl + xl + kl;
    if (name.endsWith('/') || name.startsWith('__MACOSX') || !MIME[endung(name)]) continue;
    const s = sauber(name);
    if (!s) continue;
    if (flag & 1) throw 'Das ZIP hat ein Passwort.';
    if (art === 0 && gepackt !== gross) throw 'Das ZIP ist kaputt.'; // sonst ließe sich die Größe unten falsch angeben
    if ((summe += gross) > MAXBAR) throw 'Entpackt ist das zu groß, höchstens 150 MB.';
    if (o.length >= MAXTEILE) throw 'Im ZIP sind zu viele Dateien, höchstens 400.';
    if (wo + 30 > b.length || b.readUInt32LE(wo) !== 0x04034b50) throw 'Das ZIP ist kaputt.';
    const a = wo + 30 + b.readUInt16LE(wo + 26) + b.readUInt16LE(wo + 28),
      r = b.subarray(a, a + gepackt);
    let d;
    if (art === 0) d = Buffer.from(r);
    else if (art === 8)
      try {
        d = zlib.inflateRawSync(r, { maxOutputLength: Math.max(1, gross) });
      } catch {
        throw 'Das ZIP ist kaputt.';
      }
    else throw 'Dieses ZIP-Verfahren kenne ich nicht.';
    o.push([s, d]);
  }
  return o;
}
const istHtml = (b) =>
  /^\s*(<!--|<!doctype html|<html|<head|<body|<style|<script|<canvas|<div|<svg|<meta|<title)/i.test(
    b
      .subarray(0, 600)
      .toString('utf8')
      .replace(/^\ufeff/, ''),
  );
function rahmen(datei, video) {
  return Buffer.from(
    `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}img,video{width:100%;height:100%;object-fit:cover;display:block}</style>${video ? `<video src="${datei}" autoplay loop muted playsinline></video>` : `<img src="${datei}" alt="">`}`,
  );
}
// [[Name, Inhalt], …] oder eine einzelne Datei -> fertige Dateiliste mit Startseite
function ordne(teile) {
  if (teile.some(([, b]) => !b.toString('utf8', 0, 2000).trim())) throw 'Die Datei ist leer.';
  let l = [];
  for (const [n, b] of teile) {
    if (b.length > 3 && b.readUInt32LE(0) === 0x04034b50) l.push(...zip(b));
    else if (istHtml(b) && !/\.(svg|css|js|mjs|json|txt)$/i.test(n)) l.push([/\.html?$/i.test(n) ? sauber(n) || 'index.html' : 'index.html', b]);
    else {
      const s = sauber(n);
      if (!s || !MIME[endung(s)])
        throw `Mit „${String(n).slice(0, 40)}“ kann ich nichts anfangen. Erlaubt sind HTML, ZIP, Bilder, Videos, Töne, Schriften, CSS und JS.`;
      l.push([s, b]);
    }
  }
  if (!l.length) throw 'Da ist nichts drin, was ich brauchen kann.';
  l = l.map(([n, b]) => [n.replace(/\.htm$/i, '.html'), b]);
  const w = l[0][0].split('/')[0];
  if (l.every(([n]) => n.includes('/') && n.split('/')[0] === w)) l = l.map(([n, b]) => [n.slice(w.length + 1), b]);
  if (l.reduce((x, [, b]) => x + b.length, 0) > MAXBAR) throw 'Zusammen ist das zu groß, höchstens 150 MB.';
  const h = l
    .filter(([n]) => n.endsWith('.html'))
    .sort((a, b) => a[0].split('/').length - b[0].split('/').length || b[0].endsWith('index.html') - a[0].endsWith('index.html'));
  let start = h[0] && h[0][0];
  if (!start) {
    const v = l.find(([n]) => /\.(webm|mp4)$/.test(n)) || l.find(([n]) => /\.(png|jpe?g|webp|gif|avif|svg)$/.test(n));
    if (!v) throw 'Es fehlt eine HTML-Seite, ein Video oder ein Bild.';
    start = 'index.html';
    l.push([start, rahmen(v[0].split('/').map(encodeURIComponent).join('/'), /\.(webm|mp4)$/.test(v[0]))]);
  }
  return { l, start };
}
// Vorne und hinten sind dieselbe Seite, zweimal geladen: gleiche Uhr und gleicher Zufall, damit Wellen am Schnitt zusammenpassen
// seit: Zeitpunkt, zu dem die Bar eingeschaltet wurde, für beide Ebenen derselbe
// Dazu fallen WebRTC-Verbindungen weg, die sperrt der Browser sonst nicht (alles andere ins Internet sperrt schon die CSP in server.js)
const GLEICH = `(()=>{const ap=Reflect.apply,E=Element.prototype,D=Object.getOwnPropertyDescriptor,q=E.querySelectorAll,rm=E.remove,mt=E.matches,as=E.attachShadow,an=D(MutationRecord.prototype,'addedNodes').get,nl=D(NodeList.prototype,'length').get,ni=NodeList.prototype.item,nt=D(Node.prototype,'nodeType').get,MO=MutationObserver,ob=MO.prototype.observe,W='iframe,frame,object,embed,portal,fencedframe',jeder=(l,f)=>{for(let i=0,n=ap(nl,l,[]);i<n;i++)f(ap(ni,l,[i]))},weg=(x)=>ap(rm,x,[]),sieh=(x)=>{if(ap(nt,x,[])!==1)return;if(ap(mt,x,[W]))return weg(x);jeder(ap(q,x,[W]),weg)},wache=(w)=>ap(ob,new MO((l)=>{for(let i=0;i<l.length;i++)jeder(ap(an,l[i],[]),sieh)}),[w,{childList:true,subtree:true}]);wache(document);E.attachShadow=function(o){const r=ap(as,this,[o]);wache(r);return r};for(const o of[E,window.ShadowRoot&&ShadowRoot.prototype,Document,Document.prototype,HTMLDocument.prototype])if(o)for(const n of Object.getOwnPropertyNames(o))if(/unsafe|^stream|^write(ln)?$/i.test(n))try{Object.defineProperty(o,n,{value:()=>{throw Error('In Bars gesperrt: '+n)},writable:false,configurable:false})}catch{}})();for(const n of['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','WebTransport'])try{delete window[n]}catch{}(()=>{const p=performance,n=p.now.bind(p),se=/[?&]seit=(\\d{13})/.exec(location.search),off=Math.max(0,Date.now()-(se?+se[1]:Math.floor(Date.now()/36e5)*36e5))-n(),r=requestAnimationFrame.bind(window);p.now=()=>n()+off;window.requestAnimationFrame=f=>r(t=>f(t+off));let s=20261223;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const da=new WeakSet,css=()=>{for(const a of document.getAnimations())if(!da.has(a)&&a.effect&&a.effect.getTiming().iterations===Infinity&&a.playState==='running'){da.add(a);a.startTime=-off}};for(const e of['DOMContentLoaded','load'])addEventListener(e,css);addEventListener('animationstart',css,true);addEventListener('loadedmetadata',e=>{const v=e.target;if(v.loop&&v.duration>0&&v.duration<1/0)v.currentTime=p.now()/1000%v.duration},true)})();`;
// Unser Skript steht vor allem anderen, nur ein Doctype ganz am Anfang darf davor stehen. Nie nach <head> suchen: Das könnte in einem Kommentar stehen, und dann liefe es nie
const vorn = (t, s) => {
  const m = /^\ufeff?\s{0,200}<!doctype[^>]{0,200}>/i.exec(t.slice(0, 500));
  return m ? m[0] + s + t.slice(m[0].length) : '<!doctype html>' + s + t;
};
// Ein eingebetteter Rahmen hätte sein eigenes, ungesperrtes WebRTC und könnte die IP-Adresse verraten
const RAHMEN = /<(?:iframe|portal|fencedframe)(?=[\s/>])|<(?:frame|object|embed)(?:\s+[a-z-]+\s*=|\s*\/?>)|\bsrcdoc\b|createElement(?:NS)?\([^)]{0,80}["'`](?:iframe|frame|object|embed)["'`]|RTCPeerConnection|RTCDataChannel|WebTransport/i;
module.exports = (ORT) => {
  fs.mkdirSync(ORT, { recursive: true });
  return {
    lege(teile, alt) {
      const { l, start } = ordne(teile);
      for (const [n, b] of l)
        if (/\.(html|js|mjs|svg)$/i.test(n) && RAHMEN.test(b.toString('latin1')))
          throw `In „${n}“ steckt etwas, das Verbindungen aufbauen oder fremde Seiten einbetten kann (iframe, object, embed, srcdoc, WebRTC). Das ist in Bars verboten. Bitte rausnehmen.`;
      let plaetze = {};
      const pj = l.find(([n]) => n === 'plaetze.json');
      if (pj)
        try {
          const x = JSON.parse(pj[1].toString('utf8').replace(/^\ufeff/, ''));
          if (x && typeof x === 'object' && !Array.isArray(x)) plaetze = x;
        } catch {
          throw 'Die plaetze.json im ZIP ist kaputt.';
        }
      const id = c.randomBytes(12).toString('hex'),
        d = path.join(ORT, id);
      try {
        for (const [n, b] of l) {
          const z = path.join(d, n);
          if (!z.startsWith(d + path.sep)) throw 'Komischer Dateiname.';
          fs.mkdirSync(path.dirname(z), { recursive: true });
          fs.writeFileSync(z, b, { mode: 0o600 });
        }
      } catch (e) {
        this.weg(id); // nichts Halbes liegen lassen
        throw typeof e === 'string' ? e : 'Die Dateien ließen sich nicht speichern.';
      }
      if (alt) this.weg(alt);
      return { ordner: id, start, plaetze, gross: l.reduce((x, [, b]) => x + b.length, 0) };
    },
    // Fehler, die eine KI selbst beheben kann, bevor jemand sie im Stream sieht. Nur in Dateien bis 300 KB: Größere durchzusuchen hielte den Server auf
    pruefe(o) {
      const d = path.join(ORT, o),
        h = new Set(),
        texte = [],
        da = new Set();
      (function lauf(p) {
        for (const e of fs.readdirSync(p, { withFileTypes: true })) {
          const z = path.join(p, e.name);
          if (e.isDirectory()) lauf(z);
          else {
            da.add(path.relative(d, z).replace(/\\/g, '/'));
            if (/\.(html|css|js|mjs)$/.test(e.name) && fs.statSync(z).size < 3e5)
              texte.push([path.relative(d, z).replace(/\\/g, '/'), fs.readFileSync(z, 'utf8')]);
          }
        }
      })(d);
      for (const [n, t] of texte) {
        const refs = [
          ...t.matchAll(
            /\b(?:src|poster)\s*=\s*["']([^"'<>{}$]+)["']|<link\b[^>]{0,300}?\bhref\s*=\s*["']([^"'<>{}$]+)["']|url\(\s*["']?([^"')<>{}$]+)["']?\s*\)|\bfetch\(\s*["']([^"']+)["']/gi,
          ),
        ].map((m) => (m[1] || m[2] || m[3] || m[4]).trim());
        for (const r of refs) {
          if (/^(data:|blob:|#|about:)/i.test(r)) continue;
          if (/^(https?:)?\/\//i.test(r)) {
            h.add(`${n} lädt etwas aus dem Internet: ${r.slice(0, 100)}. Bitte mit ins ZIP packen.`);
            continue;
          }
          let v;
          try {
            v = decodeURIComponent(r.split(/[?#]/)[0]);
          } catch {
            continue;
          }
          if (!v) continue;
          const z = path.resolve(path.dirname(path.join(d, n)), v);
          if (r.startsWith('/') || /^[a-z]:/i.test(v) || !z.startsWith(d + path.sep) || !da.has(path.relative(d, z).replace(/\\/g, '/')))
            h.add(`${n} sucht „${r.slice(0, 100)}“, die Datei fehlt. Pfade müssen relativ sein, Groß- und Kleinschreibung zählt.`);
        }
      }
      const alles = texte.map((x) => x[1]).join('\n');
      if (!/requestAnimationFrame|@keyframes|\.animate\(|setInterval|<video|<animate/i.test(alles))
        h.add('Ich finde keine Animation. Bars sollen sich bewegen.');
      if (/<audio[^>]{0,300}\bautoplay/i.test(alles)) h.add('Die Szene spielt von allein Ton ab. Bitte rausnehmen.');
      for (const [r, n] of [
        [/:has\(/, ':has()'],
        [/color-mix\(/, 'color-mix()'],
        [/@container\b/, '@container'],
        [/\.(toSorted|toReversed|toSpliced)\(|Object\.groupBy/, 'toSorted, toReversed, Object.groupBy'],
        [/animation-timeline|@starting-style/, 'animation-timeline, @starting-style'],
      ])
        if (r.test(alles)) h.add(`Der Browser in OBS ist alt (Chromium 103) und kennt das nicht: ${n}.`);
      if (/(^|[^-\w])mask(-image)?\s*:/.test(alles) && !alles.includes('-webkit-mask'))
        h.add('Der Browser in OBS kennt „mask“ nur als „-webkit-mask“. Schreib beides.');
      return [...h].slice(0, 12);
    },
    weg(o) {
      if (/^[0-9a-f]{24}$/.test(o)) fs.rmSync(path.join(ORT, o), { recursive: true, force: true });
    },
    // Auslieferung auf der eigenen Adresse. Hintere Ebene und Vorschau bekommen einen Stummschalter eingesetzt, sonst käme jeder Ton doppelt.
    liefere(q, a, u, such, kopf) {
      const m = /^\/b\/([0-9a-f]{24})\/(.+)$/.exec(u);
      let n;
      try {
        n = m && sauber(decodeURIComponent(m[2]));
      } catch {}
      const f = n && path.join(ORT, m[1], n),
        e = n && endung(n);
      if (!f || !MIME[e] || !f.startsWith(path.join(ORT, m[1]) + path.sep)) {
        a.writeHead(404);
        return a.end();
      }
      let st;
      try {
        st = fs.statSync(f);
        if (!st.isFile()) throw 0;
      } catch {
        a.writeHead(404);
        return a.end();
      }
      const K = {
        ...kopf,
        'Content-Type': MIME[e],
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=31536000, immutable',
      };
      if (e === 'html') {
        const stumm = such.get('stumm') === '1',
          ebene = such.get('ebene') === 'hinten' ? 'hinten' : 'vorne';
        let t = fs.readFileSync(f, 'utf8');
        const s = `<script>window.TOFFEL={ebene:"${ebene}",stumm:${stumm}};${GLEICH}${stumm ? `(()=>{const P=HTMLMediaElement.prototype,p=P.play;P.play=function(){this.muted=true;return p.call(this)};const A=window.AudioContext;if(A){const C=function(...x){const c=new A(...x);c.suspend();c.resume=()=>Promise.resolve();return c};C.prototype=A.prototype;window.AudioContext=window.webkitAudioContext=C}})();` : ''}</script>`;
        t = vorn(t, s);
        const b = Buffer.from(t);
        a.writeHead(200, { ...K, 'Content-Length': b.length });
        return a.end(q.method === 'HEAD' ? undefined : b);
      }
      const r = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '');
      let von = 0,
        bis = st.size - 1,
        s = 200;
      if (r && (r[1] || r[2])) {
        von = r[1] ? +r[1] : Math.max(0, st.size - +r[2]);
        bis = r[1] && r[2] ? Math.min(bis, +r[2]) : bis;
        if (von > bis) {
          a.writeHead(416, { 'Content-Range': 'bytes */' + st.size });
          return a.end();
        }
        s = 206;
        K['Content-Range'] = `bytes ${von}-${bis}/${st.size}`;
      }
      if (e === 'svg') K['Content-Security-Policy'] = "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:"; // als Seite geöffnet liefe darin Code ohne unsere Sperre
      a.writeHead(s, { ...K, 'Accept-Ranges': 'bytes', 'Content-Length': bis - von + 1 });
      if (q.method === 'HEAD' || !st.size) return a.end();
      pipeline(fs.createReadStream(f, { start: von, end: bis }), a, () => {});
    },
  };
};
