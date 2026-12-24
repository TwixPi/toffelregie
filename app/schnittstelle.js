// Zugang für Toffels KI: /api/… oder /mcp, der Schlüssel steht immer im Kopf der Anfrage, nie in der Adresse.
// Darf Bars anlegen und eigene ändern. Zu sehen ist davon nichts, bis ein Mensch die Bar im Dashboard freigibt.
const anleitung = (kanal) => `Du baust animierte Hintergrundszenen ("Bars") für den Twitch-Stream von ${kanal} ("Toffel").

SO MUSS DIE SZENE SEIN
- Eine HTML-Datei (index.html) oder ein ZIP mit index.html und allen Bildern, Tönen und Schriften. Alles liegt bei, nichts aus dem Internet nachladen. Das ist gesperrt, ebenso Cookies und localStorage. iframe, object, embed, srcdoc und WebRTC werden abgelehnt.
- Nichts darf blitzen: höchstens drei Helligkeitssprünge je Sekunde, besser gar keine harten. Kein Stroboskop, keine zuckenden Neonröhren. Das kann bei Zuschauern Anfälle auslösen, und es nervt.
- Feste Größe 1920 x 1080 Pixel, body ohne Rand, nichts darf scrollen.
- Alles animiert: zum Beispiel Wellen, Lichter, Rauch, Schnee. Ruhig bleiben, es läuft stundenlang neben einem Spiel. Canvas oder CSS, höchstens 30 Bilder pro Sekunde, wenig Rechenlast.
- Die Seite läuft zweimal gleichzeitig, einmal als Vordergrund und einmal als Hintergrund. Beide müssen gleich aussehen: Bewegung immer aus der Zeit berechnen (performance.now, Zeit aus requestAnimationFrame oder endlose CSS-Animation), nie pro Bild hochzählen. Der Server gibt beiden Seiten dieselbe Uhr und denselben Zufall (Math.random), darum startet performance.now() nicht bei null.
- Sie läuft in OBS, je nach Version in einem alten Browser (Chromium 103). Kein :has(), color-mix(), @container, CSS-Nesting, toSorted oder Object.groupBy. mask immer auch als -webkit-mask schreiben.
- Höchstens 80 MB hochgeladen, 150 MB entpackt, 400 Dateien. Erlaubt sind HTML, CSS, JS, JSON, Bilder, Videos, Töne und Schriften.
- Kein Ton von allein.

DIE FESTEN PLÄTZE (Pixel, Ursprung links oben)
- Bildschirm für das Spiel, 16:9: x 537, y 366, Breite 1120, Höhe 630. Zeichne nur den Rahmen darum. Die Fläche selbst wird ausgeschnitten.
- Links eine Theke: Dahinter steht Toffels Avatar (eine Figur mit Kappe). Er ist etwa 200 breit und 320 hoch, linke obere Ecke bei x 158, y 330. Die Oberkante der Theke liegt etwa bei y 640.
- Male das Regal oder die Wand hinter der Theke ganz normal fertig, ohne Figur. Dieser Bereich wird ausgeschnitten und liegt dann hinter dem Avatar.
- Chat-Tafel links unten: x 62, y 790, Breite 394, Höhe 226. Leer lassen, den Text setzt das Dashboard. Heller Text braucht dort einen dunklen Untergrund.
- Alerts (neuer Follower, Abo …): eine freie Fläche, in der sie ein paar Sekunden erscheinen, am besten über oder unter dem Bildschirm. Gut sind etwa 600 x 280, mindestens 300 x 150. Dort nur ruhigen Hintergrund malen, nichts Wichtiges wie Schilder oder Uhren. Sie darf nicht auf Chat, Avatar oder Bildschirm liegen. Jeder Alert passt sich von selbst in diese Fläche ein, egal woher er kommt.
Alerts nicht selbst zeichnen, die setzt das Dashboard.
Du darfst alles anders anordnen, zum Beispiel den Chat nach rechts. Dann miss die Plätze in deiner Szene aus und gib sie mit an.

NICHT ERLAUBT
- Keine Figur, kein Avatar, kein Spielbild, keine erfundenen Zuschauernamen, keine fremden Logos.`;
const punkt = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
  rechteck = {
    type: 'object',
    properties: {
      x: { type: 'number' },
      y: { type: 'number' },
      b: { type: 'number', description: 'Breite' },
      h: { type: 'number', description: 'Höhe' },
    },
    required: ['x', 'y', 'b', 'h'],
  };
const FELDER = {
  name: { type: 'string', description: 'Name der Bar, höchstens 40 Zeichen' },
  html: {
    type: 'string',
    description:
      'Komplette HTML-Seite als Text. Bilder, Töne und Schriften als data:-Adresse einbetten, höchstens 8 MB. Größere Szenen als ZIP über /api/bars.',
  },
  bildschirm: { ...rechteck, description: 'Fläche für das Spiel in Pixeln bei 1920x1080' },
  fenster: {
    type: 'array',
    items: punkt,
    minItems: 3,
    maxItems: 60,
    description: 'Vieleck um den Bereich hinter der Theke, in dem der Avatar steht: [[x,y],…]. Gläser und andere Dinge auf der Theke aussparen.',
  },
  tafel: { ...rechteck, description: 'Fläche für den Chattext (Innenfläche der Chat-Tafel)' },
  alerts: {
    ...rechteck,
    description:
      'Freie Fläche, in der Alerts erscheinen. Alle Alerts passen sich dort ein. Gut sind etwa 600 x 280, nicht auf Chat, Avatar oder Spiel.',
  },
  avatar: {
    type: 'object',
    properties: { x: { type: 'number' }, y: { type: 'number' }, b: { type: 'number' } },
    required: ['x', 'y', 'b'],
    description: 'Platz des Avatars: linke obere Ecke und Breite',
  },
};
const WERK = (live) => [
  {
    name: 'anleitung',
    description: 'Lies das zuerst: feste Maße und Regeln für eine Bar.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'bars_auflisten',
    description: 'Zeigt alle Bars mit Kennung und Plätzen.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'bar_anlegen',
    description: 'Legt eine neue animierte Bar an. Sie liegt danach im Dashboard und wartet auf Freigabe durch einen Menschen.',
    inputSchema: { type: 'object', properties: FELDER, required: ['name'] },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'bar_aendern',
    description: 'Ändert Szene, Name oder Plätze einer Bar, die über diese Schnittstelle angelegt wurde.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, ...FELDER }, required: ['id'] },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
  ...(live
    ? [
        {
          name: 'bar_zeigen',
          description: 'Schaltet eine Bar sofort live in den Stream. Nur benutzen, wenn Toffel das ausdrücklich sagt.',
          inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
          annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
        },
      ]
    : []),
];
// Arbeitsanweisung für eine KI, die auf Toffels PC selbst Dateien baut und Befehle ausführt
const WEGE = (b) => `

SO ARBEITEST DU
Du machst alles selbst: bauen, hochladen, ansehen, nachbessern. Toffel sagt nur, was er haben will. Er soll keine Dateien kopieren und nichts von Hand hochladen.
1. Baue die Szene in einem eigenen Unterordner und sieh sie dir im Browser bei 1920 x 1080 an.
2. Packe den Inhalt als ZIP (index.html ganz oben) und lade ihn hoch. Du bekommst eine id, den Link "ansehen" und die Liste "probleme".
3. Leg plaetze.json mit ins ZIP (neben index.html), dann stimmen die Plätze sofort, sonst gelten die Standardplätze. Leg auch vorschau.jpg dazu: 288 x 288 Pixel, quadratisch, ein Ausschnitt, an dem man die Bar sofort erkennt. Höchstens 400 KB. Sie ist das Bild auf Toffels Stream-Deck-Taste. Behebe alles aus "probleme". Öffne "ansehen" und mach ein Bildschirmfoto: Dort siehst du die Bar fertig, mit Toffel hinter der Theke und einer Fläche statt des Spiels. Mit ?linien=1 siehst du die Bereiche eingezeichnet. Der Link ändert sich bei jedem Szenentausch, nimm immer den aus der letzten Antwort.
4. Prüfe: Steht Toffel hinter der Theke und nicht davor oder in der Luft? Liegt der Rahmen genau um die Spielfläche? Ist die Chat-Tafel frei? Sitzt der Beispielalert auf freiem Hintergrund, ohne ein Schild oder sonst etwas Schönes zu verdecken? Bewegt es sich ruhig? Sonst Plätze oder Szene ändern und wieder ansehen.
5. Sag Toffel in ein, zwei Sätzen, dass die Bar im Dashboard unter „Bars“ auf seine Freigabe wartet, und gib ihm den Link "ansehen".

BEFEHLE (PowerShell, der Schlüssel liegt in schluessel.txt, Toffel bekommt ihn im Dashboard unter Bars)
$h = "Authorization: Bearer " + (Get-Content schluessel.txt -Raw).Trim()
Neue Bar:          curl.exe -sS -H $h --data-binary "@bar.zip" "${b}/api/bars?name=Neon%20Tokio"
Szene austauschen: curl.exe -sS -H $h -X PUT --data-binary "@bar.zip" "${b}/api/bars/ID"
Plätze ändern:     curl.exe -sS -H $h -X PUT -H "Content-Type: application/json" --data-binary "@plaetze.json" "${b}/api/bars/ID"
Alle Bars zeigen:  curl.exe -sS -H $h "${b}/api/bars"
Live schalten:     curl.exe -sS -H $h -X POST "${b}/api/bars/ID/zeigen"   (nur wenn Toffel es ausdrücklich sagt, und nur wenn es im Dashboard erlaubt ist)

plaetze.json, als UTF-8 speichern, jedes Feld darf fehlen:
{"name":"Neon Tokio","avatar":{"x":158,"y":330,"b":200},"bildschirm":{"x":537,"y":366,"b":1120,"h":630},"tafel":{"x":62,"y":790,"b":394,"h":226},"alerts":{"x":760,"y":50,"b":600,"h":285},"fenster":[[0,300],[405,330],[405,611],[260,623],[110,637],[0,644]]}
avatar: linke obere Ecke und Breite, die Höhe ist etwa das 1,6-Fache. Die Unterkante liegt am besten etwa 15 Pixel unter der Thekenkante. tafel: Fläche für den Chattext. alerts: Fläche für Alerts. Fehlt sie, nimmt der Server den freien Streifen über oder unter dem Bildschirm, selbst ausmessen ist besser. fenster: Vieleck um den Bereich hinter der Theke, es muss Toffel samt Kappe ganz umfassen. Seine Unterkante ist die Thekenkante, Gläser und Zapfhähne davor aussparen. Löschen kann Bars nur ein Mensch im Dashboard, höchstens 30 passen hinein.

EINE SZENE, DIE ES SCHON GIBT (zum Beispiel Toffels Strandbar)
Frag Toffel, in welchem Ordner sie liegt. Arbeite mit einer Kopie, das Original bleibt unverändert. Nimm Avatar, Spielbild, Alerts und Chat heraus, falls sie eingebaut sind, und miss die Plätze in der Szene aus, statt die Standardplätze zu nehmen.

SCHLÜSSEL
Nie anzeigen, nie in eine Szene oder ein ZIP packen, nur an ${b} schicken.
`;
module.exports = ({ basis, kanal, bar }) => {
  const ANLEITUNG = anleitung(kanal);
  async function lies(q, max) {
    const t = [];
    let n = 0;
    for await (const d of q) {
      n += d.length;
      if (n > max) throw 'Das ist zu groß.';
      t.push(d);
    }
    return Buffer.concat(t);
  }
  // Szene aus dem Befehl selbst. Der Server holt nie etwas von einer Adresse ab, die ihm jemand nennt
  const teile = (x) => (typeof x.html === 'string' && x.html ? [['index.html', Buffer.from(x.html)]] : []);
  const TU = {
    anleitung: async () => ANLEITUNG,
    bars_auflisten: async () => bar.liste(),
    bar_anlegen: async (x) => bar.anlegen(teile(x), x),
    bar_aendern: async (x) => bar.aendern(String(x.id || ''), teile(x), x),
    bar_zeigen: async (x) => bar.zeigen(String(x.id || '')),
  };
  const json = (a, s, o, k = {}) => {
      a.writeHead(s, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...k,
      });
      a.end(o === undefined ? undefined : JSON.stringify(o));
    },
    grund = (e) => (typeof e === 'string' ? e : 'Da ist bei uns etwas schiefgegangen.');
  return {
    ANLEITUNG,
    async api(q, a, u, such, erlaubt) {
      if (u === '/api/anleitung' && q.method === 'GET') {
        a.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return a.end(ANLEITUNG + WEGE(basis));
      }
      if (!erlaubt) return json(a, 401, { fehler: 'Der Schlüssel fehlt oder gilt nicht mehr.' }, { 'WWW-Authenticate': 'Bearer' });
      try {
        let m;
        if (u === '/api/bars' && q.method === 'GET') return json(a, 200, bar.liste());
        // Szene als Datei: curl -H "Authorization: Bearer …" --data-binary @bar.zip "…/api/bars?name=Meine%20Bar"
        if ((m = /^\/api\/bars(?:\/([\w-]{3,20}))?$/.exec(u)) && ['POST', 'PUT'].includes(q.method)) {
          const roh = await lies(q, 80 * 1048576),
            art = String(q.headers['content-type'] || '');
          let x = {},
            t = [];
          if (/json/.test(art)) {
            try {
              x = JSON.parse(roh.toString('utf8').replace(/^\ufeff/, ''));
            } catch {
              throw 'Das JSON ist kaputt.';
            }
            if (!x || typeof x !== 'object') throw 'Das JSON ist kaputt.';
            t = teile(x);
          } else if (roh.length) {
            t = [[such.get('datei') || (roh.subarray(0, 2).toString() === 'PK' ? 'szene.zip' : 'index.html'), roh]];
          }
          if (such.get('name')) x.name = such.get('name');
          return json(a, 200, m[1] ? bar.aendern(m[1], t, x) : bar.anlegen(t, x));
        }
        if ((m = /^\/api\/bars\/([\w-]{3,20})\/zeigen$/.exec(u)) && q.method === 'POST') return json(a, 200, bar.zeigen(m[1]));
        return json(a, 404, { fehler: 'Das gibt es hier nicht. Hilfe: ' + basis + '/api/anleitung' });
      } catch (e) {
        if (typeof e !== 'string') console.error('API:', e.message);
        return json(a, 400, { fehler: grund(e) });
      }
    },
    async mcp(q, a) {
      if (q.method !== 'POST') {
        a.writeHead(405, { Allow: 'POST' });
        return a.end();
      }
      let r;
      try {
        r = JSON.parse(await lies(q, 8 * 1048576));
      } catch {
        return json(a, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Kaputtes JSON' } });
      }
      const eins = async (m) => {
        if (!m || typeof m !== 'object' || m.id === undefined) return null;
        const gut = (o) => ({ jsonrpc: '2.0', id: m.id, result: o });
        if (m.method === 'initialize')
          return gut({
            protocolVersion: ['2025-11-25', '2025-06-18', '2025-03-26'].includes(m.params?.protocolVersion) ? m.params.protocolVersion : '2025-06-18',
            capabilities: { tools: {} },
            serverInfo: { name: 'toffels-regie', title: 'Toffels Regie', version: '1.0.0' },
            instructions: ANLEITUNG,
          });
        if (m.method === 'ping') return gut({});
        if (m.method === 'tools/list') return gut({ tools: WERK(bar.live()) });
        if (m.method === 'tools/call') {
          const n = m.params?.name;
          if (!WERK(bar.live()).some((w) => w.name === n))
            return { jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'Dieses Werkzeug gibt es nicht' } };
          try {
            const o = await TU[n](m.params.arguments || {});
            return gut({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }] });
          } catch (e) {
            if (typeof e !== 'string') console.error('MCP:', e.message);
            return gut({ isError: true, content: [{ type: 'text', text: grund(e) }] });
          }
        }
        return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Unbekannt' } };
      };
      const o = Array.isArray(r) ? (await Promise.all(r.slice(0, 20).map(eins))).filter(Boolean) : await eins(r);
      if (!o || (Array.isArray(o) && !o.length)) {
        a.writeHead(202);
        return a.end();
      }
      return json(a, 200, o);
    },
  };
};
