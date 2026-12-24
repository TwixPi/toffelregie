// Für jeden lesbar, ohne Anmeldung: was die Regie darf, der Code, der hier wirklich läuft, und die Datei für Toffels PC.
// Die Code-Seiten werden beim Start direkt aus den laufenden Dateien gelesen, nicht aus einer Kopie.
const fs = require('fs'),
  path = require('path'),
  c = require('crypto');
module.exports = ({ kopf, esc, pfad, basis, betreiber, quelle, cloudflare }) => {
  const WER = betreiber ? esc(betreiber) : 'der Betreiber',
    Wer = betreiber ? esc(betreiber) : 'Der Betreiber';
  const LESBAR = /\.(js|css|html|json|md|ps1)$/;
  const alle = (d, vor = '') =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? alle(path.join(d, e.name), vor + e.name + '/') : [vor + e.name]));
  const D = new Map(
    alle(pfad)
      .sort()
      .map((n) => [n, fs.readFileSync(path.join(pfad, n))]),
  );
  const summe = (b) => c.createHash('sha256').update(b).digest('hex');
  const DATEI = 'obs-datei/toffels-regie-obs.html';
  // Die Datei für Toffels PC: Hier kommt nur die Adresse dieser Regie hinein, an zwei Stellen
  const FERTIG = Buffer.from(D.get(DATEI).toString().replaceAll('https://regie.example', basis));
  const KURZ = [...D].filter(([n]) => LESBAR.test(n));
  const alles = () =>
    `Toffels Regie, kompletter Code (${KURZ.length} Dateien). So läuft er gerade auf diesem Server.\n` +
    `Wichtigste Dateien: ${DATEI} (läuft auf Toffels PC), regie.js (Kern), server.js (Web und Anmeldung).\n\n` +
    KURZ.map(([n, b]) => `===== ${n} =====\n${b}\n`).join('\n');
  const seite = (titel, k) => kopf(titel, 'dashboard') + `<body><main class="offen">${k}<p class="fuss"><a href="https://github.com/TwixPi/toffelregie">Code und Szenenwechsler von TwixPi</a></p></main></body></html>`;

  const SICHERHEIT = seite(
    'Was darf die Regie?',
    `<h1>Was darf die Regie, und was nicht?</h1>
<p>Kurz und ehrlich, für Toffel und für jeden, der für ihn draufschaut. Der <a href="/code">komplette Code</a> ist offen.</p>

<h2>In deinem OBS</h2>
<p>Es gibt zwei Wege, du suchst dir einen aus:</p>
<ul>
<li><b>Ohne die Datei:</b> Unsere Seite ist eine normale Browserquelle. Sie zeigt Bar, Chat und Timer und kann in OBS nichts ändern. (OBS verrät von sich aus jeder Browserquelle, welche Szene läuft und ob gestreamt wird. Wir nutzen das nicht.)</li>
<li><b>Mit der Datei auf deinem PC:</b> Zusätzlich rücken Avatar, Spielbild und Alerts bei jedem Bar-Wechsel an ihren Platz.</li>
</ul>
<p>Die Datei kann:</p>
<ul>
<li>Quellen verschieben, zuschneiden und in der Größe ändern, und zwar nur die, die du in ihr freigibst. Hast du deinen Avatar in OBS selbst zugeschnitten, bleibt das Weggeschnittene immer weg.</li>
<li>Eigene Quellen mit dem Namen „Regie …“ anlegen und wieder entfernen, und beim Einrichten die Reihenfolge von ihnen, Avatar und Alerts richtig stellen.</li>
<li>Bei freigegebenen Alerts zwei Haken herausnehmen („herunterfahren, wenn nicht sichtbar“ und „neu laden, wenn die Szene aktiv wird“) und dieselben Alerts beim Einrichten in deine Gameplay-Szene und in Szenen legen, die du dafür anhakst. So kommt kein Alert doppelt. Gelesen wird dabei nichts.</li>
<li>Auf Wunsch eine eigene Szene „Regie Kamera“ für die virtuelle Kamera anlegen (Beta). Darin liegen deine Bar-Szene und deine Hochkant-Szene, die Regie stellt nur ein, welche davon man dort sieht. Ob die virtuelle Kamera läuft, entscheidest allein du in OBS.</li>
<li>Ihre eigenen zwei Bar-Quellen eine Sekunde lang unsichtbar neben das Bild deiner Gameplay-Szene legen, wenn die Bar wechselt, während du spielst. Sonst sähe man beim Umschalten kurz die alte Bar.</li>
<li>Sehen, welche Szene gerade läuft und welche Quellen in deinen Szenen liegen. Das braucht sie, um die freigegebenen zu finden.</li>
<li>Auf Knopfdruck beim Einrichten Bilder deines Avatars und deiner Alerts machen, um sie auszumessen. Die Bilder bleiben im Fenster auf deinem PC. Gemerkt werden nur ein paar Zahlen.</li>
</ul>
<p>Die Datei kann nicht: Stream oder Aufnahme starten und stoppen, Szenen umschalten, Ton oder Mikro ändern, deine Quellen ein- und ausblenden, deinen Stream-Schlüssel lesen, die Einstellungen deiner anderen Quellen lesen (dort stehen zum Beispiel die Schlüssel deiner Alerts), Dateien auf deinem PC lesen oder schreiben.</p>

<h2>Dein OBS-Passwort</h2>
<p>Gibst du nur in die Datei auf deinem PC ein. Es bleibt dort, im Speicher des Browsers, den OBS mitbringt. Beim Einbauen steht es ein paar Sekunden in der Adresse der Quelle, bis OBS es übernommen hat. Klappt die Verbindung nicht, bleibt es dort stehen, bis du sie richtig einbaust. Hat dein OBS gar kein WebSocket-Passwort, verweigert die Datei den Dienst, denn dann stünde es jedem Programm offen. Unsere Webseite läuft innerhalb der Datei in einem eigenen Rahmen und kommt nicht heran.</p>
<p>Zwei Dinge solltest du dazu wissen. Alle HTML-Dateien von deiner Festplatte, die du in OBS lädst, können sich diesen Speicher teilen: Bau also keine fremden Overlay-Dateien ein, denen du nicht traust. Und mit eingeschaltetem WebSocket-Server ist OBS auch für andere Geräte in deinem Netz erreichbar, geschützt durch das Passwort. Nimm das lange, das OBS dir vorschlägt.</p>
<p>Was heißt das, wenn unser Server gehackt wird? Der Angreifer könnte in unseren eigenen Quellen etwas anderes anzeigen oder Ton abspielen und deine freigegebenen Quellen verschieben. An deinen Stream-Schlüssel, dein Mikro oder den Rest von OBS kommt er damit nicht. Der Code der Datei liegt auf deiner Platte und ändert sich nur, wenn du selbst eine neue herunterlädst. Während eines Hacks solltest du also nichts neu herunterladen, weder die Datei noch das Plugin.</p>
<p>Gib deine OBS-Szenensammlung nicht weiter: In den Quellen „Regie …“ steht dein Regie-Schlüssel. Ist es doch passiert, mach unter „Einrichten“ neue Links.</p>

<h2>Welche Daten zu uns kommen</h2>
<table>
<tr><th>Was</th><th>Wie lange</th></tr>
<tr><td>Position und Größe der freigegebenen Quellen, ob Bar oder Gameplay läuft, wie deine Alert-Quellen heißen, die Zahlen vom Ausmessen</td><td>Positionen im Arbeitsspeicher, dauerhaft nur nach „Platz merken“ oder „Platz aus OBS übernehmen“. Freigabe, Alert-Namen und Messzahlen, bis du sie änderst</td></tr>
<tr><td>Twitch-Name, Kennung und letzte Anmeldung von allen, die sich anmelden. Dazu, welche Geräte und Stream Decks angemeldet sind (nur als Prüfsumme)</td><td>bis ein Chef den Eintrag entfernt, der Name im Protokoll darunter bleibt länger</td></tr>
<tr><td>Wer in der Regie was gemacht hat</td><td>300 Einträge, dann fallen alte weg</td></tr>
<tr><td>Dein öffentlicher Twitch-Chat, für die Einblendung</td><td>die letzten 60 Nachrichten, nur im Arbeitsspeicher</td></tr>
<tr><td>Zugriffe auf die Webseite (IP-Adresse, Uhrzeit, Seite) beim Server und ${cloudflare ? 'bei Cloudflare' : 'dem, der davor steht'}</td><td>übliche Server-Protokolle, werden nach einer Weile überschrieben</td></tr>
</table>
<p>Kein Bild von dir oder deinem Avatar, kein Bild aus OBS, kein Ton.</p>
${cloudflare ? '<p>Die Verbindung zur Webseite läuft über Cloudflare, wie bei sehr vielen Seiten. Die könnten technisch mitlesen, auch dein Regie-Passwort. Dein OBS-Passwort kommt dort nie vorbei.</p>' : ''}
<p>Emotes und Abzeichen im Chat laden OBS und die Regie-Seite direkt von Twitch, 7TV, BTTV und FrankerFaceZ. Die sehen dabei deine IP-Adresse, so wie bei jedem Twitch-Zuschauer mit diesen Erweiterungen.</p>

<h2>Wer reinkommt</h2>
<ul>
<li>Du mit deinem Passwort oder mit Twitch, und wen du oder ein Chef freigibt. Die Twitch-Anmeldung bekommt keine Rechte an deinem Kanal.</li>
<li>Dein erstes Passwort hat jemand für dich gemacht und kennt es also. Setz unter „Zugriff“ ein eigenes oder schalte die Anmeldung mit Passwort ab. Wer mit Passwort da ist, steht im Protokoll mit dem Zusatz „mit Passwort“.</li>
<li>${betreiber ? `${Wer} betreibt den Server und ist als Chef eingetragen. Du kannst ${WER} wie jeden anderen herabstufen oder sperren.` : 'Wer beim ersten Start als Chef eingetragen wurde, lässt sich wie jeder andere herabstufen oder sperren.'} Wer den Server betreibt, kann ihn technisch immer verändern, das ist bei jeder Webseite so.</li>
<li>Sperren und ein neues Passwort beenden sofort alle Anmeldungen, Stream Decks und KI-Schlüssel, die daran hängen. „Mich überall abmelden“ gibt es unter „Zugriff“. Die OBS-Links siehst nur du.</li>
<li>Ein Chef kann sich einen eigenen Bereich für sein eigenes OBS anlegen, zum Beispiel zum Ausprobieren. Der hat eigene Links, eine eigene Bar-Auswahl und eigene Plätze. Er kann in deinem OBS nichts ändern, und dein Bereich nichts in seinem. Verliert er den Chef-Status, geht er sofort aus. Entfernst du ihn aus der Liste, wird er gelöscht.</li>
<li>Jeder Befehl steht mit Namen im Protokoll, auch die vom Betreiber. Gleiche Befehle kurz hintereinander stehen dort einmal. Auf der Webseite kann niemand etwas löschen. Wer den Server betreibt, könnte es technisch.</li>
</ul>

<h2>Was im Bild landen kann</h2>
<ul>
<li>Lässt du deine KI einrichten, bekommt sie nur einen Einmal-Code (30 Minuten, einmal einlösbar, nur du kannst ihn machen). Das Skript dazu löst ihn ein, legt den Regie-Link mit deinem Windows-Konto verschlüsselt ab und zeigt weder ihn noch dein OBS-Passwort an. Was die KI selbst auf deinem PC darf, entscheidest du bei ihr, nicht wir. Vor jeder Änderung macht das Skript eine Sicherung: <a href="/ki">Erklärung</a>, <a href="/ki/regie.ps1">Skript</a>.</li>
<li>Jede Szene hat einen eigenen Link, den alle Chefs sehen. Er zeigt nur diese Szene, ohne Chat und Timer, und kann nichts steuern. Man kann ihn jederzeit einzeln erneuern.</li>
<li>Neue Bars von deiner KI bleiben gesperrt, bis ein Chef sie freigibt. Es sei denn, du erlaubst ihr ausdrücklich, selbst live zu schalten.</li>
<li>Bars laufen eingesperrt auf einer eigenen Adresse. Aus dem Internet nachladen ist gesperrt, und sie kommen weder an die Regie noch an OBS. Eine mit Absicht böse gebaute Bar könnte aber später etwas anderes zeigen oder abspielen als in der Vorschau, und ganz dicht ist so eine Sperre im Browser nie. Sie könnte ihrem Erbauer zum Beispiel deine IP-Adresse verraten. Gib darum nur frei, was du oder deine KI gebaut habt.</li>
<li>Der Chat erscheint 3 Sekunden verzögert. Was AutoMod oder Mods bis dahin löschen, ist nie zu sehen. Danach Gelöschtes verschwindet sofort.</li>
</ul>

<h2>Stream Deck</h2>
<p>Das Plugin spricht mit der Stream-Deck-Software und mit unserer Webseite, sonst mit nichts. Sein Schlüssel kann Bars wechseln, archivieren und Plätze merken. Anmelden kann man sich damit nicht. Es aktualisiert sich nicht von selbst. Wie jedes Stream-Deck-Plugin läuft es mit deinen Windows-Rechten, darum liegt auch sein Code offen.</p>

<h2>Alles wieder loswerden</h2>
<ul>
<li>Datei doppelklicken, verbinden, „Aus OBS entfernen“, Datei löschen.</li>
<li>Stream-Deck-Plugin deinstallieren.</li>
<li>In OBS ein neues WebSocket-Passwort machen.</li>
<li>Deine Einträge auf dem Server löscht ${WER} auf Zuruf.</li>
</ul>`,
  );

  const LISTE = seite(
    'Kompletter Code',
    `<h1>Der komplette Code</h1>
<p>Diese Seiten lesen die Dateien, mit denen der Server gestartet ist, nicht eine Kopie. Beweisen kann das eine Webseite nie, prüfen kannst du aber alles, was bei dir läuft: die Datei für OBS und das Stream-Deck-Plugin.</p>
<p><b>Für eine KI:</b> Gib ihr diese eine Adresse, darin steht alles am Stück: <a href="/code/alles.txt">${basis}/code/alles.txt</a></p>${quelle ? `
<p><b>Derselbe Code auf GitHub:</b> <a href="${quelle}">${quelle}</a>. Die Prüfsummen unten müssen zu den Dateien dort passen.</p>` : ''}
<p>Bilder, Schriften und die fertigen Bars sind kein Code und liegen getrennt. Bars laufen eingesperrt auf einer eigenen Adresse.</p>
<p><b>Am wichtigsten:</b> <a href="/code/${DATEI}">${DATEI}</a>, der einzige Teil, der Zugriff auf OBS hat. Er läuft auf Toffels PC.</p>
<p>So wie du sie <a href="/datei">herunterlädst</a>, steht zusätzlich die Adresse dieser Seite darin (statt <code>https://regie.example</code>, zwei Stellen). Prüfsumme deiner Datei (SHA-256): <code>${summe(FERTIG)}</code></p>
<table><tr><th>Datei</th><th>Größe</th><th>SHA-256</th></tr>
${[...D].map(([n, b]) => `<tr><td>${LESBAR.test(n) ? `<a href="/code/${esc(encodeURI(n))}">${esc(n)}</a>` : esc(n)}</td><td>${(b.length / 1024).toFixed(1).replace('.', ',')} KB</td><td><code>${summe(b).slice(0, 16)}…</code></td></tr>`).join('\n')}
</table>`,
  );

  const WEGE = /^\/(sicherheit|code|datei)$|^\/code\/[\w@%. /-]+$/;
  return {
    passt: (u) => WEGE.test(u),
    zeig(a, u, KOPF) {
      const aus = (typ, k, z = {}) => {
        a.writeHead(200, { ...KOPF, 'Content-Type': typ + '; charset=utf-8', 'Cache-Control': 'no-store', ...z });
        a.end(k);
      };
      if (u === '/sicherheit') return aus('text/html', SICHERHEIT);
      if (u === '/code') return aus('text/html', LISTE);
      if (u === '/code/alles.txt') return aus('text/plain', alles());
      if (u === '/datei') return aus('text/html', FERTIG, { 'Content-Disposition': 'attachment; filename="toffels-regie-obs.html"' });
      let n = '';
      try {
        n = decodeURIComponent(u.slice(6));
      } catch {}
      if (D.has(n) && LESBAR.test(n)) return aus('text/plain', D.get(n));
      a.writeHead(404, { ...KOPF, 'Content-Type': 'text/plain; charset=utf-8' });
      a.end('Diese Datei gibt es nicht.');
    },
  };
};
