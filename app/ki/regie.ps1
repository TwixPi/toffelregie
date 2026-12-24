# Toffels Regie: Werkzeuge für deine KI (und für dich). Läuft mit dem PowerShell, das in jedem Windows steckt.
# Code und Szenenwechsler von TwixPi, https://github.com/TwixPi/toffelregie (Lizenz dort)
#
# Was es tut: OBS-Einstellungen sichern und zurückspielen, und unsere Datei toffels-regie-obs.html unsichtbar in Edge oder Chrome bedienen.
# Alles, was in OBS passiert, macht diese Datei. Was sie darf, steht dort in ERLAUBT.
# Was es NIE tut: Passwörter oder Schlüssel anzeigen oder verschicken. Das WebSocket-Passwort liest es aus deinen OBS-Einstellungen und gibt es nur an die Datei auf diesem PC.
# Der Regie-Link liegt verschlüsselt in »verbindung.txt«, lesbar nur mit deinem Windows-Konto.
# Antworten sind JSON.
param(
  [Parameter(Position = 0)][string]$Tat = 'hilfe',
  [string]$Code, [string]$Bar, [string]$Spiel, [string]$Avatar, [string]$Bildschirm, [string]$Alerts,
  [string]$Was, [string]$Szene, [string]$Szenen, [string]$Stand, [switch]$Ja, [switch]$Frag
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch {}
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$ADRESSE = 'https://regie.example' # trägt der Server beim Herunterladen ein
$ORT = $PSScriptRoot
$DATEI = Join-Path $ORT 'toffels-regie-obs.html'
$LINK = Join-Path $ORT 'verbindung.txt'
$SICHER = Join-Path $ORT 'Sicherung'

function Send-Antwort($d) {
  if ($Frag) { Write-Host ''; Write-Host $d.text } else { $d | ConvertTo-Json -Depth 12 }
  exit ([int](-not $d.ok))
}
function Stop-Mit([string]$text) { Send-Antwort ([ordered]@{ ok = $false; text = $text }) }

# ---------- OBS auf diesem PC
function Get-Obs {
  $p = Get-Process obs64 -ErrorAction SilentlyContinue | Where-Object { $_.Path } | Sort-Object StartTime | Select-Object -First 1
  $exe = if ($p) { $p.Path } else {
    @((Get-ItemProperty 'HKLM:\SOFTWARE\OBS Studio' -ErrorAction SilentlyContinue).'(default)', "$env:ProgramFiles\obs-studio", "${env:ProgramFiles(x86)}\Steam\steamapps\common\OBS Studio") |
      Where-Object { $_ } | ForEach-Object { Join-Path $_ 'bin\64bit\obs64.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  }
  if (-not $exe) { return $null }
  $wurzel = Split-Path (Split-Path (Split-Path $exe))
  $tragbar = (Test-Path -LiteralPath (Join-Path $wurzel 'portable_mode.txt')) -or (Test-Path -LiteralPath (Join-Path $wurzel 'obs_portable_mode.txt'))
  $daten = if ($tragbar) { Join-Path $wurzel 'config\obs-studio' } else { Join-Path $env:APPDATA 'obs-studio' }
  [pscustomobject]@{ Exe = $exe; Daten = $daten; Laeuft = [bool]$p; Prozess = $p; Version = (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion; Mehrere = @(Get-Process obs64 -ErrorAction SilentlyContinue).Count -gt 1 }
}
function Get-WebSocket($obs) {
  $f = Join-Path $obs.Daten 'plugin_config\obs-websocket\config.json'
  if (-not (Test-Path -LiteralPath $f)) { return [pscustomobject]@{ Datei = $f; Da = $false; An = $false } }
  $c = [IO.File]::ReadAllText($f) | ConvertFrom-Json
  [pscustomobject]@{ Datei = $f; Da = $true; An = [bool]$c.server_enabled; Port = $c.server_port; MitPasswort = [bool]($c.auth_required -and $c.server_password); Geheim = $c.server_password }
}
function Need-Obs {
  $o = Get-Obs
  if (-not $o) { Stop-Mit 'OBS ist auf diesem PC nicht zu finden.' }
  $o
}
# Offene Fenster eines Programms: Kennung und Titel
function Get-Fenster([int]$id) {
  if (-not ('ToffelsRegie.Fenster' -as [type])) {
    Add-Type -Namespace ToffelsRegie -Name Fenster -MemberDefinition @'
public delegate bool Jedes(System.IntPtr h, System.IntPtr l);
[System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool EnumWindows(Jedes f, System.IntPtr l);
[System.Runtime.InteropServices.DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint p);
[System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern int GetWindowText(System.IntPtr h, System.Text.StringBuilder s, int n);
[System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsWindowVisible(System.IntPtr h);
[System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l);
public static void Schliessen(long h) { PostMessage((System.IntPtr)h, 0x10, System.IntPtr.Zero, System.IntPtr.Zero); }
public static System.Collections.Generic.Dictionary<long, string> Liste(uint pid) {
  var r = new System.Collections.Generic.Dictionary<long, string>();
  EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); if (p == pid && IsWindowVisible(h)) { var s = new System.Text.StringBuilder(300); GetWindowText(h, s, 300); if (s.Length > 0) r[(long)h] = s.ToString(); } return true; }, System.IntPtr.Zero);
  return r;
}
'@
  }
  [ToffelsRegie.Fenster]::Liste([uint32]$id).GetEnumerator() | ForEach-Object { [pscustomobject]@{ Id = $_.Key; Titel = $_.Value } }
}
# Ordentlich schließen wie mit dem X, nie abschießen. Die Fenster »Fehlende Dateien« und »Plugin-Fehler« zeigt OBS oft beim Start und lässt sich davor nicht schließen. Es zuzumachen ändert nichts
function Close-Obs($obs) {
  if (-not $obs.Laeuft) { return }
  $p = $obs.Prozess
  for ($i = 0; $i -lt 10 -and -not $p.HasExited; $i++) {
    $l = @(Get-Fenster $p.Id)
    $extra = @($l | Where-Object { $_.Titel -notmatch '^OBS (Studio )?\d' })
    $fehlt = @($extra | Where-Object { $_.Titel -match '^(Fehlende Dateien|Missing Files|Plugin-Fehler|Plugin Load Error)$' })
    if ($fehlt) { $fehlt | ForEach-Object { [ToffelsRegie.Fenster]::Schliessen($_.Id) }; Start-Sleep -Milliseconds 700; continue }
    if ($i % 4 -eq 0) { $l | Where-Object { $_.Titel -match '^OBS (Studio )?\d' } | ForEach-Object { [ToffelsRegie.Fenster]::Schliessen($_.Id) } }
    if ($p.WaitForExit(3000)) { break }
  }
  if (-not $p.HasExited) {
    $t = @(Get-Fenster $p.Id | Where-Object { $_.Titel -notmatch '^OBS (Studio )?\d' } | ForEach-Object { "»$($_.Titel)«" }) -join ', '
    Stop-Mit ('OBS geht nicht zu.' + $(if ($t) { " Offen ist noch: $t. Mach das zu" } else { ' Bitte schließ es selbst' }) + ' und starte das hier noch mal. Verändert wurde nichts.')
  }
  Start-Sleep -Milliseconds 800
}
# Über den Explorer starten: So gehört OBS zu Windows und geht nicht mit der KI zusammen aus
function Start-Obs($obs) {
  $l = Join-Path $ORT 'OBS starten.lnk'
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut($l)
  $s.TargetPath = $obs.Exe
  $s.WorkingDirectory = Split-Path $obs.Exe
  $s.Save()
  Start-Process explorer.exe -ArgumentList "`"$l`""
  # Warten, bis es wirklich bereit ist
  for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Milliseconds 500
    $c = New-Object Net.Sockets.TcpClient
    try { $c.Connect('127.0.0.1', 4455); break } catch { if ($i -gt 40 -and (Get-Process obs64 -ErrorAction SilentlyContinue) -and -not (Get-WebSocket $obs).An) { break } } finally { $c.Dispose() }
  }
  Start-Sleep 3
}

# ---------- Sicherung: Szenen, Profile, Einstellungen und die Freigaben der Regie. Jede Datei wird danach verglichen
# Der Stream-Schlüssel (service.json) und die Zugänge verbundener Konten (Token in basic.ini) kommen nie mit. Beim Zurückspielen bleiben die aktuellen stehen
$TEILE = 'basic', 'global.ini', 'user.ini', 'plugin_config\obs-websocket'
$GEHEIM = '(?mi)^([^\S\r\n]*[^=\r\n\[;#]*token[^=\r\n]*)=([^\r\n]*)'
function Get-Teile($wurzel) {
  foreach ($t in $TEILE) {
    $p = Join-Path $wurzel $t
    if (Test-Path -LiteralPath $p) { Get-ChildItem -LiteralPath $p -Recurse -File -Force | Where-Object { $_.Name -notlike 'service.json*' } | ForEach-Object { $_.FullName.Substring($wurzel.TrimEnd('\').Length + 1) } }
  }
}
function Read-Abschnitte([string]$text) {
  $w = @{}; $a = ''
  foreach ($z in $text -split '\r?\n') { if ($z -match '^\s*\[(.+)\]') { $a = $Matches[1] } elseif ($z -match '^\s*([^=;#]+)=(.*)$') { $w["$a|$($Matches[1].Trim())"] = $Matches[2] } }
  $w
}
# basic.ini ohne Zugänge. Mit -Jetzt stehen dort die Werte, die gerade in OBS gelten, was es dort nicht gibt, fällt weg
function Convert-Profil([string]$text, $jetzt) {
  if ($null -eq $jetzt) { return [regex]::Replace($text, $GEHEIM, '$1=') }
  $a = ''
  $l = foreach ($z in $text -split '(?<=\n)') {
    if ($z -match '^\s*\[(.+)\]') { $a = $Matches[1] }
    $m = [regex]::Match($z, $GEHEIM)
    if (-not $m.Success) { $z; continue }
    $k = "$a|$($m.Groups[1].Value.Trim())"
    if ($jetzt.ContainsKey($k)) { $m.Groups[1].Value + '=' + $jetzt[$k] + ($z -replace '^[^\r\n]*', '') }
  }
  -join $l
}
function Copy-Teile($von, $nach, [switch]$Zurueck) {
  $l = @(Get-Teile $von)
  $anders = @{}
  foreach ($f in $l) {
    $z = Join-Path $nach $f
    [void](New-Item -ItemType Directory -Force (Split-Path $z))
    if ($f -like 'basic\profiles\*\basic.ini*') {
      $da = @{}
      if ($Zurueck -and (Test-Path -LiteralPath $z)) { $da = Read-Abschnitte ([IO.File]::ReadAllText($z)) }
      $roh = [IO.File]::ReadAllBytes((Join-Path $von $f))
      $bom = $roh.Length -ge 3 -and $roh[0] -eq 239 -and $roh[1] -eq 187 -and $roh[2] -eq 191
      $t = Convert-Profil ([IO.File]::ReadAllText((Join-Path $von $f))) $(if ($Zurueck) { $da } else { $null })
      [IO.File]::WriteAllText($z, $t, (New-Object Text.UTF8Encoding $bom))
      if ([IO.File]::ReadAllText($z) -cne $t) { throw "Die Kopie von $f stimmt nicht." }
      $anders[$f] = 1
    } else { Copy-Item -LiteralPath (Join-Path $von $f) -Destination $z -Force }
  }
  foreach ($f in $l) {
    if ($anders[$f]) { continue }
    if ((Get-FileHash -LiteralPath (Join-Path $von $f)).Hash -ne (Get-FileHash -LiteralPath (Join-Path $nach $f)).Hash) { throw "Die Kopie von $f stimmt nicht mit dem Original überein." }
  }
  $l.Count
}
# Behalten werden »original« und die letzten zehn. Aus älteren Sicherungen dieses Skripts kommen Stream-Schlüssel und Zugänge nachträglich heraus
function Clear-Alte {
  $alle = @(Get-ChildItem -LiteralPath $SICHER -Directory | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'info.json') })
  $alle | Where-Object { $_.Name -match '^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d$' } | Sort-Object Name -Descending | Select-Object -Skip 10 | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force -Confirm:$false }
  foreach ($o in $alle) {
    $p = Join-Path $o.FullName 'basic\profiles'
    if (-not (Test-Path -LiteralPath $p)) { continue }
    foreach ($f in Get-ChildItem -LiteralPath $p -Recurse -File -Force) {
      if ($f.Name -like 'service.json*') { Remove-Item -LiteralPath $f.FullName -Force -Confirm:$false }
      elseif ($f.Name -like 'basic.ini*') {
        $t = [IO.File]::ReadAllText($f.FullName); $n = Convert-Profil $t $null
        if ($n -cne $t) { [IO.File]::WriteAllText($f.FullName, $n, (New-Object Text.UTF8Encoding $false)) }
      }
    }
  }
}
function New-Sicherung($obs, [string]$grund) {
  $szenen = Join-Path $obs.Daten 'basic\scenes'
  if (-not (Test-Path -LiteralPath $szenen)) { throw "In $($obs.Daten) liegen keine Szenen." }
  $erste = -not (Test-Path -LiteralPath (Join-Path $SICHER 'original'))
  $name = if ($erste) { 'original' } else { (Get-Date).ToString('yyyy-MM-dd_HH-mm-ss') }
  $ziel = Join-Path $SICHER $name
  $tmp = "$ziel.unfertig"
  # OBS schreibt manchmal genau in diesem Moment. Dann einfach noch mal
  for ($i = 1; ; $i++) {
    try { $n = Copy-Teile $obs.Daten $tmp; break } catch { if ($i -ge 4) { throw }; Start-Sleep 1 }
  }
  $l = @(foreach ($f in Get-ChildItem -LiteralPath (Join-Path $tmp 'basic\scenes') -Filter *.json) { ([IO.File]::ReadAllText($f.FullName) | ConvertFrom-Json).name }) # wirft, wenn eine Szenensammlung kaputt ist
  [IO.File]::WriteAllText((Join-Path $tmp 'info.json'), ([ordered]@{ zeit = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'); grund = $grund; obs = $obs.Version; dateien = $n; szenensammlungen = $l } | ConvertTo-Json))
  Rename-Item -LiteralPath $tmp -NewName $name
  # Zurück per Doppelklick, ohne KI
  [IO.File]::WriteAllText((Join-Path $ORT 'ZURUECK - alles wie vorher.cmd'), "@echo off`r`nchcp 65001 >nul`r`ntitle Toffels Regie: zurueck`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"%~dp0regie.ps1`" zurueck -Frag`r`necho.`r`npause`r`n", (New-Object Text.ASCIIEncoding))
  Clear-Alte
  [ordered]@{ name = $name; ordner = $ziel; dateien = $n; szenensammlungen = $l }
}
function Get-Sicherungen {
  if (Test-Path -LiteralPath $SICHER) {
    Get-ChildItem -LiteralPath $SICHER -Directory | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'info.json') } | ForEach-Object {
      $i = [IO.File]::ReadAllText((Join-Path $_.FullName 'info.json')) | ConvertFrom-Json
      [ordered]@{ name = $_.Name; zeit = $i.zeit; grund = $i.grund; szenensammlungen = @($i.szenensammlungen) }
    }
  }
}
# OBS schreibt die letzten Änderungen erst beim Schließen auf die Platte. Für den genauen Stand geht es darum kurz zu und wieder auf
function Save-Genau($obs, $grund) {
  if (-not $obs.Laeuft) { return (Save-Kopie $obs $grund) }
  if ($obs.Mehrere) { Stop-Mit 'OBS ist mehrmals offen. Schließ alle bis auf eins.' }
  $live = Test-Live $obs
  if ($live) { Stop-Mit 'Er ist gerade live oder nimmt auf. Jetzt wird nichts verändert.' }
  if ($null -eq $live -and -not $Ja) { Stop-Mit 'Für eine genaue Sicherung muss OBS kurz zu und wieder auf. Ob er gerade live ist, lässt sich nicht prüfen. Frag ihn, dann noch mal mit -Ja.' }
  Close-Obs $obs
  try { Save-Kopie $obs $grund } finally { Start-Obs $obs }
}
# Vor jeder Änderung. Gibt es noch kein »original«, wird das jetzt genau gemacht
function Save-Vorher($obs, $grund) {
  if (Test-Path -LiteralPath (Join-Path $SICHER 'original')) { Save-Kopie $obs $grund } else { Save-Genau $obs $grund }
}
function Save-Kopie($obs, $grund) {
  try { New-Sicherung $obs $grund } catch { Stop-Mit "Die Sicherung hat nicht geklappt, darum wurde nichts verändert: $($_.Exception.Message)" }
}

# ---------- Unsere Datei unsichtbar bedienen, in einem Browserfenster mit eigenem, leerem Profil
function Get-Browser {
  foreach ($n in 'msedge.exe', 'chrome.exe') {
    foreach ($r in 'HKLM:', 'HKCU:') {
      $p = (Get-ItemProperty "$r\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$n" -ErrorAction SilentlyContinue).'(default)'
      if ($p -and (Test-Path -LiteralPath $p.Trim('"'))) { return $p.Trim('"') }
    }
  }
}
function Send-Ws($ws, $d) {
  $b = [Text.Encoding]::UTF8.GetBytes(($d | ConvertTo-Json -Depth 8 -Compress))
  [void]$ws.SendAsync((New-Object ArraySegment[byte] (, $b)), 'Text', $true, [Threading.CancellationToken]::None).Wait(10000)
}
function Read-Ws($ws, [int]$id, [int]$sek) {
  $ende = (Get-Date).AddSeconds($sek)
  $p = New-Object byte[] 65536
  while ((Get-Date) -lt $ende) {
    $m = New-Object IO.MemoryStream
    do {
      $r = $ws.ReceiveAsync((New-Object ArraySegment[byte] (, $p)), [Threading.CancellationToken]::None)
      while (-not $r.Wait(200)) { if ((Get-Date) -gt $ende) { throw 'Der Browser antwortet nicht.' } }
      $m.Write($p, 0, $r.Result.Count)
    } until ($r.Result.EndOfMessage)
    $j = [Text.Encoding]::UTF8.GetString($m.ToArray()) | ConvertFrom-Json
    if ($j.id -eq $id) { return $j }
  }
  throw 'Der Browser antwortet nicht.'
}
function Invoke-Regie([string]$tat, $d = @{}, [switch]$OhneLink, [int]$Sek = 60) {
  $obs = Need-Obs
  if (-not $obs.Laeuft) { Stop-Mit 'OBS läuft nicht. Starte es und probier es noch mal.' }
  $w = Get-WebSocket $obs
  if (-not $w.An) { Stop-Mit 'In OBS ist der WebSocket-Server aus. Sag Toffel Bescheid, schließ OBS, ruf »websocket-an -Ja« auf und starte OBS wieder.' }
  if (-not $w.MitPasswort) { Stop-Mit 'Der WebSocket-Server in OBS hat kein Passwort, dann könnte jedes Programm auf dem PC OBS steuern. OBS schließen, »websocket-an -Ja«, OBS starten.' }
  if ($w.Port -ne 4455) { Stop-Mit "Der WebSocket-Server in OBS läuft auf Port $($w.Port). Die Regie braucht 4455 (OBS: Werkzeuge, WebSocket-Servereinstellungen)." }
  if (-not (Test-Path -LiteralPath $DATEI)) { Stop-Mit 'Unsere OBS-Datei fehlt. Erst »verbinden« aufrufen.' }
  $d = @{} + $d
  $d.pw = $w.Geheim
  if (-not $OhneLink) {
    if (-not (Test-Path -LiteralPath $LINK)) { Stop-Mit 'Noch nicht mit der Regie verbunden. Erst »verbinden -Code …« aufrufen, den Code macht Toffel auf der Webseite unter »Einrichten«.' }
    try { $d.link = (New-Object Management.Automation.PSCredential 'x', ([IO.File]::ReadAllText($LINK).Trim() | ConvertTo-SecureString)).GetNetworkCredential().Password } catch { Stop-Mit 'Die gespeicherte Verbindung lässt sich nicht lesen. Hol dir einen neuen Code und ruf »verbinden« noch mal auf.' }
  }
  $b = Get-Browser
  if (-not $b) { Stop-Mit 'Dafür braucht es Edge oder Chrome auf dem PC.' }
  $profil = Join-Path ([IO.Path]::GetTempPath()) ('toffels-regie-' + [guid]::NewGuid().ToString('N'))
  $pr = $null; $ws = $null
  try {
    $pr = Start-Process -FilePath $b -PassThru -WindowStyle Hidden -ArgumentList @('--headless=new', "--user-data-dir=`"$profil`"", '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets', ('"' + ([Uri]$DATEI).AbsoluteUri + '#ki"'))
    $tor = Join-Path $profil 'DevToolsActivePort'
    for ($i = 0; $i -lt 100 -and -not (Test-Path -LiteralPath $tor); $i++) { Start-Sleep -Milliseconds 150 }
    Start-Sleep -Milliseconds 300
    $port = [int]([IO.File]::ReadAllLines($tor)[0])
    $seite = $null
    for ($i = 0; $i -lt 60 -and -not $seite; $i++) {
      $seite = (Invoke-RestMethod "http://127.0.0.1:$port/json" -TimeoutSec 5) | Where-Object { $_.type -eq 'page' -and $_.url -like 'file:*#ki' } | Select-Object -First 1
      if (-not $seite) { Start-Sleep -Milliseconds 150 }
    }
    if (-not $seite) { throw 'Unsere OBS-Datei ließ sich nicht öffnen.' }
    $ws = New-Object Net.WebSockets.ClientWebSocket
    if (-not $ws.ConnectAsync([Uri]$seite.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait(8000)) { throw 'Der Browser antwortet nicht.' }
    $da = $false
    for ($i = 1; $i -le 60 -and -not $da; $i++) {
      Send-Ws $ws @{ id = $i; method = 'Runtime.evaluate'; params = @{ expression = 'typeof regieKI==="function"'; returnByValue = $true } }
      $da = (Read-Ws $ws $i 10).result.result.value
      if (-not $da) { Start-Sleep -Milliseconds 150 }
    }
    if (-not $da) { throw 'Unsere OBS-Datei ist zu alt oder liegt in einem Ordner, der aufgeräumt wird. Ruf »verbinden« mit einem neuen Code auf, dann kommt die neue.' }
    Send-Ws $ws @{ id = 900; method = 'Runtime.evaluate'; params = @{ expression = ('regieKI("' + $tat + '",' + ($d | ConvertTo-Json -Depth 6 -Compress) + ').then(JSON.stringify)'); returnByValue = $true; awaitPromise = $true } }
    $a = (Read-Ws $ws 900 $Sek).result
    if (-not $a.result.value) { throw 'Unsere OBS-Datei hat einen Fehler gemeldet.' }
    $a.result.value | ConvertFrom-Json
  } catch {
    $x = $_.Exception
    while ($x.InnerException) { $x = $x.InnerException }
    [pscustomobject]@{ ok = $false; text = $x.Message }
  } finally {
    if ($ws) { try { Send-Ws $ws @{ id = 999; method = 'Browser.close' } } catch {}; $ws.Dispose() }
    if ($pr) { if (-not $pr.WaitForExit(5000)) { Stop-Process -Id $pr.Id -Force -ErrorAction SilentlyContinue } }
    # Nur das eigene, eben angelegte Wegwerf-Profil
    for ($i = 0; $i -lt 10 -and (Test-Path -LiteralPath $profil); $i++) { Remove-Item -LiteralPath $profil -Recurse -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 200 }
  }
}
function Test-Live($obs) {
  if (-not $obs.Laeuft) { return $false }
  $w = Get-WebSocket $obs
  if (-not ($w.An -and $w.MitPasswort -and $w.Port -eq 4455 -and (Test-Path -LiteralPath $DATEI) -and (Get-Browser))) { return $null }
  $a = Invoke-Regie 'live' -OhneLink -Sek 25
  if ($a.ok) { [bool]$a.live } else { $null }
}
function Get-Lage {
  if (-not (Test-Path -LiteralPath $LINK)) { return [ordered]@{ ok = $true; verbunden = $false; text = 'Noch nicht mit der Regie verbunden.' } }
  $l = (New-Object Management.Automation.PSCredential 'x', ([IO.File]::ReadAllText($LINK).Trim() | ConvertTo-SecureString)).GetNetworkCredential().Password
  Invoke-RestMethod "$ADRESSE/ki/lage" -Headers @{ Authorization = 'Bearer ' + $l.Split('#')[1] } -TimeoutSec 15
}

# ---------- Befehle
try {
  switch ($Tat) {
    'pruefen' {
      $obs = Get-Obs
      if (-not $obs) { Stop-Mit 'OBS ist auf diesem PC nicht zu finden.' }
      $w = Get-WebSocket $obs
      Send-Antwort ([ordered]@{
          ok = $true
          obs = [ordered]@{ version = $obs.Version; laeuft = $obs.Laeuft; mehrereOffen = $obs.Mehrere; einstellungen = $obs.Daten }
          webSocket = [ordered]@{ an = $w.An; mitPasswort = [bool]$w.MitPasswort; port = $w.Port }
          browser = [bool](Get-Browser)
          obsDatei = Test-Path -LiteralPath $DATEI
          mitRegieVerbunden = Test-Path -LiteralPath $LINK
          sicherungen = @(Get-Sicherungen).Count
        })
    }
    'websocket-an' {
      $obs = Need-Obs
      $w = Get-WebSocket $obs
      if ($w.An -and $w.MitPasswort) { Send-Antwort ([ordered]@{ ok = $true; text = 'Der WebSocket-Server ist schon an und hat ein Passwort.' }) }
      if (-not $Ja) { Stop-Mit 'Das schaltet in OBS den WebSocket-Server mit Passwort ein. Frag Toffel, dann noch mal mit -Ja.' }
      if ($obs.Laeuft) { Stop-Mit 'Dafür muss OBS zu sein, sonst überschreibt es die Einstellung wieder.' }
      $s = Save-Vorher $obs 'vor dem Einschalten des WebSocket-Servers'
      $c = if ($w.Da) { [IO.File]::ReadAllText($w.Datei) | ConvertFrom-Json } else { [pscustomobject]@{} }
      $neu = @{ server_enabled = $true; auth_required = $true; first_load = $false; server_port = 4455 }
      if (-not $c.server_password) {
        $z = New-Object byte[] 24; $r = [Security.Cryptography.RandomNumberGenerator]::Create(); $r.GetBytes($z); $r.Dispose()
        $neu.server_password = [Convert]::ToBase64String($z) -replace '[+/=]', 'x'
      }
      foreach ($k in $neu.Keys) { $c | Add-Member -NotePropertyName $k -NotePropertyValue $neu[$k] -Force }
      [void](New-Item -ItemType Directory -Force (Split-Path $w.Datei))
      [IO.File]::WriteAllText($w.Datei, ($c | ConvertTo-Json))
      Send-Antwort ([ordered]@{ ok = $true; text = 'Der WebSocket-Server ist an. Jetzt OBS starten.'; sicherung = $s })
    }
    'obs-starten' { $obs = Need-Obs; if (-not $obs.Laeuft) { Start-Obs $obs }; Send-Antwort ([ordered]@{ ok = $true; text = 'OBS startet.' }) }
    'verbinden' {
      if (-not $Code) { Stop-Mit 'Es fehlt -Code. Den macht Toffel auf der Webseite unter »Einrichten«, er gilt 30 Minuten und nur einmal.' }
      # Zuerst die Datei: Klappt das nicht, ist der Code noch nicht verbraucht
      Invoke-WebRequest -UseBasicParsing "$ADRESSE/datei" -OutFile "$DATEI.neu"
      try { $a = Invoke-RestMethod "$ADRESSE/ki/code" -Method Post -ContentType 'application/json' -Body (@{ code = $Code } | ConvertTo-Json) -TimeoutSec 20 }
      catch { Remove-Item -LiteralPath "$DATEI.neu"; Stop-Mit 'Dieser Code gilt nicht (mehr). Toffel macht auf der Webseite unter »Einrichten« mit einem Klick einen neuen.' }
      Move-Item -LiteralPath "$DATEI.neu" -Destination $DATEI -Force
      [IO.File]::WriteAllText($LINK, (ConvertTo-SecureString $a.link -AsPlainText -Force | ConvertFrom-SecureString))
      Send-Antwort ([ordered]@{ ok = $true; text = 'Verbunden. Unsere OBS-Datei liegt in »Toffels Regie« und muss dort bleiben.' })
    }
    'uebersicht' { Send-Antwort (Invoke-Regie 'uebersicht') }
    'einbauen' {
      if (-not $Bar) { Stop-Mit 'Es fehlt -Bar, die Szene für die Bar.' }
      $s = Save-Vorher (Need-Obs) "vor dem Einbauen in »$Bar«"
      $a = Invoke-Regie 'einbauen' @{ bar = $Bar; spiel = $Spiel; avatar = $Avatar; bildschirm = $Bildschirm; alerts = @($Alerts -split '\\?\|' | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
      $a | Add-Member -NotePropertyName sicherung -NotePropertyValue $s.name -Force
      Send-Antwort $a
    }
    'hochkant' {
      if (-not $Szene) { Stop-Mit 'Es fehlt -Szene, die Szene bei Aitum Vertical.' }
      $s = Save-Vorher (Need-Obs) 'vor dem Hochkant-Einbau'
      $a = Invoke-Regie 'hochkant' @{ szene = $Szene }
      $a | Add-Member -NotePropertyName sicherung -NotePropertyValue $s.name -Force
      Send-Antwort $a
    }
    'alerts' {
      if (-not $Szenen) { Stop-Mit 'Es fehlt -Szenen, die Szenen mit senkrechtem Strich getrennt.' }
      $s = Save-Vorher (Need-Obs) 'vor dem Dazulegen der Alerts'
      $a = Invoke-Regie 'alerts' @{ szenen = @($Szenen -split '\\?\|' | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
      $a | Add-Member -NotePropertyName sicherung -NotePropertyValue $s.name -Force
      Send-Antwort $a
    }
    'messen' { if (-not $Was) { Stop-Mit 'Es fehlt -Was: »avatar« oder der Name eines Alerts.' }; Send-Antwort (Invoke-Regie 'messen' @{ was = $Was } -Sek 100) }
    'entfernen' { $s = Save-Vorher (Need-Obs) 'vor dem Entfernen'; $a = Invoke-Regie 'entfernen'; $a | Add-Member -NotePropertyName sicherung -NotePropertyValue $s.name -Force; Send-Antwort $a }
    'lage' { Send-Antwort (Get-Lage) }
    'sichern' {
      $s = Save-Genau (Need-Obs) 'von Hand'
      Send-Antwort ([ordered]@{ ok = $true; text = "Gesichert und verglichen: $($s.dateien) Dateien. Zurück geht es mit »ZURUECK - alles wie vorher« im Ordner »Toffels Regie«."; sicherung = $s })
    }
    'sicherungen' { Send-Antwort ([ordered]@{ ok = $true; sicherungen = @(Get-Sicherungen) }) }
    'zurueck' {
      $name = if ($Stand) { $Stand } else { 'original' }
      $i = Get-Sicherungen | Where-Object { $_.name -eq $name }
      if (-not $i) { Stop-Mit "Die Sicherung »$name« gibt es nicht." }
      $obs = Need-Obs
      if ($obs.Mehrere) { Stop-Mit 'OBS ist mehrmals offen. Schließ alle bis auf eins.' }
      $live = Test-Live $obs
      if ($live) { Stop-Mit 'Du bist gerade live oder nimmst auf. Jetzt wird nichts verändert.' }
      if ($Frag) {
        Write-Host "Dein OBS wird wieder so wie am $($i.zeit)."
        Write-Host 'Alles, was danach in OBS geändert wurde, ist dann weg. Es wird vorher noch mal gesichert.'
        if ($obs.Laeuft) { Write-Host 'OBS geht dafür kurz zu und wieder auf.' }
        if ($null -eq $live) { Write-Host 'Achtung: Ob du gerade live bist, lässt sich nicht prüfen.' }
        if ((Read-Host 'Zurück? J und Enter') -notmatch '^\s*[jJyY]') { Stop-Mit 'Abgebrochen, nichts verändert.' }
      } elseif (-not $Ja) { Stop-Mit "Das setzt OBS auf den Stand vom $($i.zeit) zurück, OBS geht dafür kurz zu. Frag Toffel, dann noch mal mit -Ja." }
      $lief = $obs.Laeuft
      Close-Obs $obs
      $s = Save-Kopie $obs "vor dem Zurücksetzen auf »$name«"
      $n = Copy-Teile (Join-Path $SICHER $name) $obs.Daten -Zurueck
      if ($lief) { Start-Obs $obs }
      Send-Antwort ([ordered]@{ ok = $true; text = "Fertig. Dein OBS ist wieder wie am $($i.zeit). Stream-Schlüssel und verbundene Konten sind geblieben, wie sie waren." ; dateien = $n; vorherGesichertAls = $s.name })
    }
    default { Send-Antwort ([ordered]@{ ok = $true; text = "Befehle: pruefen, verbinden, uebersicht, einbauen, messen, lage, hochkant, sichern, sicherungen, zurueck, entfernen, websocket-an, obs-starten. Erklärung: $ADRESSE/ki" }) }
  }
} catch {
  Stop-Mit "Unerwarteter Fehler: $($_.Exception.Message)"
}
