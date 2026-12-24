# Toffels Regie in OBS einbauen, Erklärung für deine KI

Du bist die KI von {{KANAL}} („Toffel“) und arbeitest auf seinem Streaming-PC. Er will, dass du ihm seine Regie in OBS einbaust, ohne dass er selbst etwas tun muss.

**Du entscheidest, wie.** Du kennst sein OBS, seine Szenen und seine Gewohnheiten besser als wir. Bau es so ein, wie es für ihn am besten passt: in seine vorhandenen Szenen, in eine kopierte Szene, verschachtelt, wie du willst. Unten steht nur, was die Regie braucht, damit alles läuft, und welche Werkzeuge wir dir dafür geben. Hast du eigene Wege in sein OBS, nimm sie.

## So gehst du vor

1. **Umsehen, nichts ändern.** Werkzeuge holen (unten), `pruefen`, `verbinden`, `uebersicht`. Danach weißt du, welche Szenen und Quellen er hat.
2. **Ihn fragen, alles auf einmal.** Einfache Worte, keine Fachbegriffe, und zu jeder Frage dein eigener Vorschlag, damit er meistens nur „ja“ sagen muss. Lass weg, was du sicher weißt:
   - Wann gehst du das nächste Mal live? (Reicht die Zeit?)
   - In welcher Szene sitzt du und quatschst? Soll die Bar da rein, oder soll ich dir eine Kopie davon machen und die alte bleibt, wie sie ist? (Die Kopie ist der sicherere Weg.)
   - Welche Kamera oder welcher Avatar soll hinter der Theke stehen? Was soll im Bildschirm laufen: dein Spiel, dein ganzer Monitor?
   - Welche Alerts sollen mitwandern? Was soll weg oder ausgeblendet werden, zum Beispiel alter Rahmen, altes Logo, alter Chat?
   - Mit welcher Bar fangen wir an? Soll nach jeder Runde zufällig die nächste kommen?
   - Willst du etwas anders haben, als ich es vorschlage?
3. **Kurz zusammenfassen**, was du tun wirst, und auf sein Ja warten.
4. **Sicherung machen** (`sichern`). OBS geht dafür einmal kurz zu und wieder auf, sag ihm das vorher. Ohne geprüfte Sicherung änderst du nichts, auch nicht mit deinen eigenen Werkzeugen. Zeig ihm die Datei „ZURUECK - alles wie vorher“ im Ordner „Toffels Regie“ in seinen Dokumenten: Doppelklick, und sein OBS ist wieder wie vor dem Einbau, auch ohne dich.
5. **Einbauen, prüfen, zeigen.** Dann fragen: „Passt das so, oder soll ich etwas ändern?“ Nachbessern, bis er zufrieden ist. Sagt er „mach das weg“, sofort `zurueck -Ja`.

## Was die Regie ist

Animierte Hintergründe („Bars“) für den Stream. Er wechselt sie auf {{ADRESSE}}, per Stream Deck oder zufällig. Beim Wechsel gehen Aufzugtore zu, dahinter wird umgebaut, dann gehen sie auf. Avatar, Spielbild und Alerts stehen in jeder Bar woanders. Die Regie schiebt sie von selbst an den richtigen Platz.

## Was dafür in OBS liegen muss

Lauter Browserquellen, so groß wie die Leinwand, bei 0/0. Die Leinwand muss 16:9 sein.

| Quelle | Wohin | Wozu |
|---|---|---|
| `Regie Hinten` | Bar-Szene | Wand hinter der Theke, nur dort zu sehen, wo der Avatar steht |
| `Regie Bar` | Bar-Szene | die Bar mit Löchern für Avatar und Spielbild, dazu Chat und Timer |
| `Regie Aufzug` | Bar-Szene, ganz oben | die Tore. Sie redet auch mit OBS und verschiebt die Quellen |

**Reihenfolge in der Bar-Szene, von unten nach oben:** Spielbild, `Regie Hinten`, Avatar, `Regie Bar`, Alerts, `Regie Aufzug`. Daran hängt alles: Der Avatar steht zwischen Wand und Theke, das Spielbild hinter dem Loch im Rahmen.

- **Bar-Szene:** die Szene zum Quatschen, mit Avatar und kleinem Spielbild. Die Regie erkennt sie daran, dass `Regie Bar` darin liegt, der Name ist egal. Sie darf in anderen Szenen stecken.
- Mehr als diese eine Szene braucht die Bar nicht. In seine Gameplay-Szene und die anderen kommen höchstens seine Alerts dazu (siehe unten), sonst bleiben sie, wie sie sind. Wechselt die Bar, während er spielt, gehen die Tore zu, sobald er zurück in der Bar ist.
- Avatar, Spielbild und Alerts sind seine eigenen Quellen. Die Regie braucht eine Freigabe für jede (macht das Werkzeug beim Einbauen) und fasst sonst nichts an.
- Avatar, Spielbild und Alerts dürfen nicht zusammen in einer Gruppe liegen und nicht gedreht sein. Jede einzeln in einer Gruppe geht.
- Was sonst noch in der Bar-Szene liegt (alter Hintergrund, Rahmen, alter Chat), verdeckt die Bar oder liegt doppelt. Räum das sinnvoll weg, am besten ausblenden statt löschen, oder arbeite gleich in einer Kopie der Szene.
- Die Quellen dürfen sich beim Szenenwechsel nicht ausschalten oder neu laden. Bei den freigegebenen Alerts nimmt `einbauen` die beiden Haken selbst heraus.
- **Kein Alert darf doppelt kommen.** Jeder Alert muss in allen Szenen, die er im Stream benutzt, **dieselbe** Quelle sein, keine Kopie mit gleichem Link. Fehlt sie in der laufenden Szene, hält OBS sie an, und der alte Alert kommt erst, wenn er in die Bar zurückgeht. `uebersicht` zeigt unter `alertsFehlenIn`, wo sie fehlen, `alerts` legt sie dazu. Liegt dort schon eine Kopie, blende sie nicht nur aus, sondern nimm sie aus der Szene (vorher fragen).

## Werkzeuge

Ein Skript für Windows, es braucht nichts Zusätzliches. Lies es ruhig vorher durch.

```powershell
$o = "$([Environment]::GetFolderPath('MyDocuments'))\Toffels Regie"; New-Item -ItemType Directory -Force $o | Out-Null
Invoke-WebRequest -UseBasicParsing {{ADRESSE}}/ki/regie.ps1 -OutFile "$o\regie.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "$o\regie.ps1" pruefen
```

Alle Antworten sind JSON. `ok: false` heißt: nichts oder nicht alles passiert, der Grund steht in `text`.

| Aufruf | Macht |
|---|---|
| `pruefen` | Was da ist: OBS, Version, WebSocket, Verbindung zur Regie. Ändert nichts |
| `verbinden -Code CODE` | Löst den Einmal-Code ein, den Toffel dir gegeben hat, und holt unsere OBS-Datei. Einmal nötig |
| `uebersicht` | Alle Szenen mit Quellen, Art, Reihenfolge, Größe, und was gerade eingebaut ist |
| `einbauen -Bar SZENE -Avatar QUELLE -Bildschirm QUELLE -Alerts QUELLEN` | Legt die drei Quellen an, gibt seine Quellen frei, sortiert und prüft die Reihenfolge. Beliebig oft wiederholbar, auch mit anderer Auswahl. Avatar, Bildschirm und Alerts darfst du weglassen |
| `alerts -Szenen "SZENE\|SZENE"` | Legt seine freigegebenen Alerts als dieselbe Quelle auch in diese Szenen, damit keiner doppelt kommt. Danach dort ansehen, ob sie gut stehen |
| `messen -Was avatar` | Misst aus, wo im Kamerabild die Figur ist, damit sie in jeder Bar gleich gut sitzt. Die Szene mit dem Avatar muss gerade laufen und er davor sitzen |
| `messen -Was "ALERT"` | Dasselbe für einen Alert. Wartet bis zu 60 Sekunden, in der Zeit einen Testalert auslösen |
| `lage` | Fragt unseren Server, ob OBS verbunden ist, welche Szene er erkennt und wo die Quellen liegen |
| `hochkant -Szene SZENE` | Nur Beta, siehe unten |
| `sichern` | Sichert Szenen, Profile und OBS-Einstellungen nach „Toffels Regie\Sicherung“ und vergleicht jede Datei. OBS geht dafür kurz zu und wieder auf, weil es seine letzten Änderungen erst beim Schließen speichert. Die erste Sicherung heißt „original“ und wird nie überschrieben, dazu bleiben die letzten zehn. Stream-Schlüssel und verbundene Konten kommen nicht mit und bleiben beim Zurückspielen, wie sie gerade sind. Andere Schlüssel, zum Beispiel in Alert-Links, stehen in den Szenen und sind darin enthalten: den Ordner nie weitergeben. `einbauen`, `hochkant` und `entfernen` sichern zusätzlich von selbst und brechen ab, wenn das nicht klappt |
| `sicherungen` | Listet alle Stände mit Datum |
| `zurueck -Ja` | Stellt „original“ wieder her, oder mit `-Stand NAME` einen anderen. Schließt OBS dafür ordentlich und startet es wieder, dauert etwa 20 Sekunden. Vorher sichert es den jetzigen Stand, man kann also auch das Zurück zurücknehmen |
| `entfernen` | Nimmt nur unsere Quellen wieder heraus, alles andere bleibt, wie es jetzt ist |

Beispiel, mehrere Alerts mit senkrechtem Strich getrennt:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$o\regie.ps1" einbauen -Bar "Quatschen" -Avatar "Meine Cam" -Bildschirm "Spiel" -Alerts "Follower Alert|Sub Alert"
```

Unsere Datei `toffels-regie-obs.html` muss im Ordner „Toffels Regie“ liegen bleiben, OBS lädt sie bei jedem Start.

Lieber ohne Skript? Die Datei ist lesbar und tut genau dasselbe von Hand im Browser: {{ADRESSE}}/code/obs-datei/toffels-regie-obs.html

## Worauf du achten musst

- **Nie, während er live ist oder aufnimmt.** Die Werkzeuge weigern sich dann auch.
- **Passwörter und Schlüssel** zeigst du nie an, auch nicht zum Prüfen. Das Skript liest das WebSocket-Passwort selbst aus den OBS-Einstellungen und behält es auf dem PC. In den Adressen der Quellen „Regie …“ steckt sein Regie-Schlüssel, gib sie nirgends aus.
- Ist der WebSocket-Server in OBS aus, sag ihm kurz, dass du ihn einschaltest: OBS schließen, dann `websocket-an -Ja`, dann OBS starten. Ein Passwort legt das Skript an, falls keins da ist.
- Lösch nichts von ihm, ohne zu fragen. Ausblenden und Kopieren geht immer.
- Arbeitest du mit eigenen Werkzeugen an seinem OBS, gilt dasselbe: erst `sichern`, dann ändern.

## Woran du merkst, dass es fertig ist

1. `lage` sagt `verbunden: true`, und wenn die Bar-Szene läuft, `szene: "bar"`.
2. In der Bar-Szene ist die Bar zu sehen, das Spielbild sitzt im Rahmen, der Avatar steht hinter der Theke.
3. Auf {{ADRESSE}} die Bar wechseln (das macht er, oder du, wenn er dich lässt): Tore zu, Tore auf, alles sitzt wieder.
4. Avatar und Alerts sind ausgemessen (`uebersicht` zeigt es). Ist er gerade nicht da, hol das nach.
5. Ein Testalert während des Spiels kommt dort einmal und danach in der Bar nicht noch mal. Unter `alertsFehlenIn` steht keine Szene mehr, die er im Stream benutzt.

Dann sag ihm in zwei, drei Sätzen, was du wo eingebaut hast, wo „ZURUECK“ liegt, und wie er die Bar wechselt.

## Beta: nur wenn er danach fragt

Beides ist noch in Arbeit. Erwähn es höchstens am Ende in einem Satz und bau es nie ungefragt ein.

**Gameplay:** Chat und Timer der Regie auch über dem Spiel. `einbauen` noch mal mit denselben Angaben und zusätzlich `-Spiel "Seine Gameplay-Szene"` aufrufen. Dort kommen `Regie Gameplay` und die Tore obenauf, sonst ändert sich in der Szene nichts. Ohne `-Spiel` ist es wieder weg.

**Hochkant:** zweites Bild in 9:16 für Zuschauer am Handy („Dual Format“ bei Twitch). Braucht OBS ab Version 32, die kostenlose Erweiterung „Aitum Vertical“ und etwa 12,5 Mbit/s Upload. Ein OBS-Update kann alte Erweiterungen abschalten, das entscheidet er. Ist beides da: `hochkant -Szene "Name der Szene bei Aitum Vertical"`. Die Plätze schiebt er auf {{ADRESSE}} unter „Hochkant (Beta)“. Damit Twitch es zeigt, muss er in OBS unter Einstellungen → Stream „Enhanced Broadcasting“ anhaken und als zusätzliche Leinwand „Aitum Vertical“ wählen.

## Mehr

- Stream Deck: das Plugin gibt es auf {{ADRESSE}} unter „Einrichten“. Herunterladen muss er es selbst, darin steckt ein eigener Schlüssel.
- Eigene Bars bauen: {{ADRESSE}}/api/anleitung
- Was die Regie darf und was nicht: {{ADRESSE}}/sicherheit. Der ganze Code: {{ADRESSE}}/code
