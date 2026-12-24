# Prueft die Sicherung in app/ki/regie.ps1 an einem nachgemachten OBS-Ordner. Das echte OBS ist nie beteiligt.
# Aufruf: powershell -NoProfile -ExecutionPolicy Bypass -File test/sichertest.ps1
$ErrorActionPreference = 'Stop'
$T = Join-Path ([IO.Path]::GetTempPath()) ('regie-sichertest-' + $PID); $schlecht = 0
function Ok($n, $x) { if ($x) { "OK   $n" } else { "FEHLER $n"; $script:schlecht++ } }
# Nur Funktionen und Vorgaben aus dem Skript holen, nichts davon ausfuehren
$a = [Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot '..\app\ki\regie.ps1'), [ref]$null, [ref]$null)
$a.FindAll({ param($k) $k -is [Management.Automation.Language.FunctionDefinitionAst] }, $false) | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }
$a.EndBlock.Statements | Where-Object { $_.Extent.Text -match '^\$(TEILE|GEHEIM) =' } | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }
$ORT = "$T\regie"; $SICHER = "$ORT\Sicherung"; $D = "$T\obs"; $P = "$D\basic\profiles\Mein Profil"
$obs = @{ Daten = $D; Version = 'x' }
function Schreib($p, $t) { [void](New-Item -ItemType Directory -Force (Split-Path $p)); [IO.File]::WriteAllText($p, $t, (New-Object Text.UTF8Encoding $false)) }
function Lies($p) { [IO.File]::ReadAllText($p) }
try {
  [void](New-Item -ItemType Directory -Force $SICHER)
  Schreib "$D\basic\scenes\Szenen.json" '{"name":"Szenen","sources":[1]}'
  Schreib "$P\service.json" '{"settings":{"key":"live_GEHEIM1"}}'; Schreib "$P\service.json.bak" 'live_GEHEIM1'
  $ini = "[General]`r`nName=Müller`r`n[Twitch]`r`nToken=GEHEIM2`r`nRefreshToken=GEHEIM3`r`nName=ich`r`n[Video]`r`nFPS=60`r`n"
  Schreib "$P\basic.ini" $ini; Schreib "$D\user.ini" "[Basic]`r`nProfile=x`r`n"
  $s = New-Sicherung $obs 'Test'
  $alles = (Get-ChildItem $SICHER -Recurse -File | ForEach-Object { Lies $_.FullName }) -join '|'
  Ok 'kein Stream-Schluessel und kein Token in der Sicherung' ($alles -notmatch 'GEHEIM' -and -not (Get-ChildItem $SICHER -Recurse -Filter 'service.json*'))
  Ok 'Szenen und uebriges Profil sind drin' ($alles -match '"sources":\[1\]' -and $alles -match 'Name=Müller' -and $alles -match 'FPS=60' -and $s.name -eq 'original')
  Ok 'das Original bleibt unberuehrt' ((Lies "$P\basic.ini") -ceq $ini)
  # Danach aendert sich etwas: neuer Schluessel, neues Token, andere Szenen
  Schreib "$P\service.json" '{"settings":{"key":"live_NEU1"}}'; Schreib "$P\basic.ini" ($ini -replace 'GEHEIM2', 'NEU2' -replace 'GEHEIM3', 'NEU=3=' -replace 'FPS=60', 'FPS=30'); Schreib "$D\basic\scenes\Szenen.json" '{"name":"Szenen","sources":[2]}'
  [void](Copy-Teile "$SICHER\original" $D -Zurueck)
  Ok 'Zurueck: Szenen und Einstellungen wie vorher' ((Lies "$D\basic\scenes\Szenen.json") -match '\[1\]' -and (Lies "$P\basic.ini") -ceq ($ini -replace 'GEHEIM2', 'NEU2' -replace 'GEHEIM3', 'NEU=3='))
  Ok 'Zurueck: der aktuelle Stream-Schluessel bleibt' ((Lies "$P\service.json") -match 'live_NEU1')
  # Alte Sicherungen: hoechstens zehn, und nachtraeglich ohne Schluessel
  foreach ($i in 10..24) { Schreib "$SICHER\2026-01-$($i)_10-00-00\info.json" '{}'; Schreib "$SICHER\2026-01-$($i)_10-00-00\basic\profiles\p\service.json" 'GEHEIM'; Schreib "$SICHER\2026-01-$($i)_10-00-00\basic\profiles\p\basic.ini" "[Twitch]`nToken=GEHEIM`n" }
  Schreib "$SICHER\Eigenes\info.json" '{}'
  $s = New-Sicherung $obs 'Test 2'; $n = @(Get-ChildItem $SICHER -Directory | ForEach-Object Name)
  Ok 'original, Eigenes und die letzten zehn bleiben' ($n.Count -eq 12 -and $n -contains 'original' -and $n -contains 'Eigenes' -and $n -contains $s.name -and $n -notcontains '2026-01-10_10-00-00' -and $n -contains '2026-01-24_10-00-00')
  Ok 'alte Sicherungen verlieren ihre Schluessel' (-not (Get-ChildItem $SICHER -Recurse -File | Where-Object { (Lies $_.FullName) -match 'GEHEIM|NEU' }))
} finally { if (Test-Path $T) { Remove-Item $T -Recurse -Force -Confirm:$false } }
"Sicherung: $schlecht schlecht"; exit $schlecht
