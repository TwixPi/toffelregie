# Toffelregie

Dashboard für Stream-Einblendungen in OBS: animierte Bars, der Avatar steht hinter der Theke, ein Aufzug als Übergang, dazu Alerts, Chat, Timer und ein Stream-Deck-Plugin.

**Code und Szenenwechsler von [TwixPi](https://github.com/TwixPi).** Frei nutzbar, wenn du das öffentlich dazusagst, siehe [Lizenz](#lizenz).

Hier liegt der reine Code. Bilder, Schriften und die fertigen Bars sind nicht dabei. Ohne sie zeichnet der Code einfache Ersatzgrafiken und bringt eine kleine Beispielbar mit, es läuft also trotzdem alles.

Node.js 22, keine Abhängigkeiten, kein Bauschritt. Was du liest, ist genau das, was läuft.

## Was darf das Ding?

Zugriff auf OBS hat nur **eine** Datei: [`app/obs-datei/toffels-regie-obs.html`](app/obs-datei/toffels-regie-obs.html). Sie liegt auf dem PC des Streamers, nicht auf dem Server. Oben steht `ERLAUBT`, die vollständige Liste der OBS-Befehle. Stream und Aufnahme steuern, Szenen wechseln, Ton und Mikro, Stream-Schlüssel: steht nicht drin, geht nicht.

- Das OBS-Passwort bleibt auf dem PC. Die Webseite läuft in der Datei nur in einem Rahmen und kann bitten: „Stell den Avatar dorthin.“ Ob das geht, entscheidet die Datei.
- Die Datei ändert sich nie von selbst.
- Wer die Datei nicht will, nimmt einfache Browserquellen. Bars, Chat und Timer laufen dann trotzdem.
- Alles Weitere steht auf der Seite `/sicherheit` (im Code: [`app/offen.js`](app/offen.js)). Dort steht auch, was technisch nicht ganz dicht zu bekommen ist.

Jede laufende Regie zeigt unter `/code` ihre Dateien mit Prüfsummen. Damit lässt sich vergleichen, ob sie zu diesem Repo passen.

## Aufbau

| Datei | Wofür |
|---|---|
| `app/einstellungen.js` | liest die Einstellungen, sagt beim Start, was fehlt |
| `app/server.js` | Web: Anmeldung, Rechte, Auslieferung |
| `app/regie.js` | Kern: Bars, Plätze, Befehle (`TUN`), Protokoll |
| `app/obs-datei/` | die Datei für den PC des Streamers |
| `app/bruecke.js` | der Draht zwischen Webseite und Datei, kann nur bitten |
| `app/szene.js`, `fahrt.js` | die Einblendung in OBS und der Aufzug |
| `app/dashboard.js`, `kulissen.js`, `bauen.js`, `alarm.js` | das Dashboard |
| `app/bars.js`, `ansehen.js` | nimmt neue Bars an, sperrt sie ein, zeigt sie zur Probe |
| `app/schnittstelle.js` | Zugang für eine KI, die Bars baut (API und MCP) |
| `app/deck.js`, `deck/` | das Stream-Deck-Plugin. Die Profile sind ZIPs mit JSON darin |
| `app/chat.js`, `icons.js` | liest den öffentlichen Chat, holt Emotes und Abzeichen |
| `app/offen.js` | die Seiten `/sicherheit`, `/code` und `/datei` |
| `app/ersatz.js`, `beispiel/` | Grafiken und Bar aus Code |

## Selbst hosten

Du brauchst einen Server mit Docker und zwei Adressen (Domains oder Subdomains), die auf ihn zeigen.

```sh
git clone https://github.com/TwixPi/toffelregie.git
cd toffelregie
cp .env.beispiel .env        # ausfüllen
docker compose up -d --build
docker compose exec regie node app/passwort.js
```

Der letzte Befehl zeigt einmal das Passwort. Damit anmelden, unter „Zugriff“ ein eigenes setzen, dann „Einrichten“ öffnen und den Schritten folgen. Startet die Regie nicht, sagt `docker compose logs regie`, welche Einstellung fehlt.

Kommt niemand mehr rein, macht derselbe Befehl jederzeit ein neues Passwort.

### Updates

Es gibt keine automatischen Updates, und die Regie fragt auch nirgends nach welchen. Wer ein neueres will, sieht sich die Änderungen an und holt sie selbst:

```sh
git pull
docker compose up -d --build
```

Ändert sich die Datei für OBS, sagt das Dashboard Bescheid. Heruntergeladen wird auch sie nur von Hand.

### Eigene Bilder und Bars

Alles im Ordner `material/` ist freiwillig. Was fehlt, wird ersetzt.

```
material/
  bilder/   bar.webp, spiel.webp (Hintergrund im Dashboard)
            schacht.webp 1920x745, tor-breit-l/-r.webp zusammen 1920x1080, tor-hoch-l/-r.webp zusammen 1080x1920 (Aufzug)
  schrift/  schmal.woff2, rund.woff2
  deck/     Symbole fürs Stream Deck, Namen wie in app/ersatz.js
  bars/     fertige Bars als ZIP, Aufbau wie app/beispiel/
```

Neue Bars lädt man sonst einfach im Dashboard hoch. Wie eine Bar aussehen muss, steht unter `/api/anleitung`.

### Sichern

Alles Eigene liegt im Docker-Volume `daten`: Einstellungen, hochgeladene Bars und Prüfsummen, keine Passwörter im Klartext. Die Links für OBS stehen dort drin, also nicht herumreichen.

## Ausprobieren ohne Server

```sh
LOKAL=1 KANAL=meinkanal BESITZER=1 node app/server.js
```

Dann `http://localhost:8080/testlogin?id=1&name=meinkanal` öffnen. In diesem Modus kann sich jeder ohne Passwort anmelden, darum hört er nur auf dem eigenen PC.

## Tests

```sh
docker run --rm --network none -v "$PWD:/t:ro" -w /t node:22-alpine node test/regietest.js
docker run --rm --network none -v "$PWD:/t:ro" -w /t node:22-alpine node test/ohnetest.js
docker run --rm --network none -v "$PWD:/t:ro" -w /t node:22-alpine node test/decktest.js app
python test/dateitest.py    # die OBS-Datei gegen ein nachgebautes OBS, braucht Playwright und Edge
```

## Lizenz

Jeder darf den Code kostenlos benutzen, verändern und selbst hosten. Bedingung: Wer ihn öffentlich einsetzt, zum Beispiel im Stream, nennt den Urheber öffentlich, etwa in den Kanal-Infos:

> Code und Szenenwechsler von TwixPi, https://github.com/TwixPi/toffelregie

Die Hinweise auf den Seiten der Regie bleiben stehen. Genaues steht in [LICENSE](LICENSE).

**English:** Free to use, modify and self-host, as long as you publicly credit "Code and scene switcher by TwixPi, https://github.com/TwixPi/toffelregie" wherever you use it publicly. See [LICENSE](LICENSE).
