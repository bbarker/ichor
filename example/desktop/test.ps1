# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Plays Moths on Windows, by a script and then as a player would start it: test.ps1 MOTHS.exe PICTURES
param([Parameter(Mandatory)][string]$Program, [Parameter(Mandatory)][string]$Pictures)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Pictures | Out-Null
$Program = (Resolve-Path $Program).Path
$Pictures = (Resolve-Path $Pictures).Path

@"
wait 5
shot $Pictures\title.png
tap Enter
wait 400
down ArrowRight
wait 40
up ArrowRight
wait 60
shot $Pictures\night.png
wait 2800
shot $Pictures\morning.png
quit
"@ | Set-Content "$Pictures\script.txt"
$run = Start-Process $Program -ArgumentList "--script `"$Pictures\script.txt`" --saves `"$Pictures\saves`" --size 960x540" -PassThru -RedirectStandardError "$Pictures\errors.txt"
if (-not $run.WaitForExit(120000)) { $run.Kill(); throw 'the script does not end' }
Get-Content "$Pictures\errors.txt"
if ($run.ExitCode -ne 0) { throw "the game ended with $($run.ExitCode)" }

Add-Type -AssemblyName System.Drawing
function Brightness([string]$Name, [int]$X, [int]$Y) {
    $picture = [System.Drawing.Bitmap]::new("$Pictures\$Name.png")
    try { $picture.GetPixel($X, $Y).GetBrightness() } finally { $picture.Dispose() }
}
if ((Brightness title 480 250) -lt 0.4) { throw 'the lantern has no light' }
if ((Brightness title 5 5) -gt 0.1) { throw 'the night is not dark' }
if ((Brightness night 700 270) -le (Brightness night 300 270)) { throw 'the lantern did not go to the right' }
$best = [int](Get-Content -Raw "$Pictures\saves\best.json")
if ($best -lt 1) { throw 'nothing was saved' }
"The script caught $best moths."

# Without a script there are real time, sound, and saves in %APPDATA%.
$run = Start-Process $Program -PassThru
Start-Sleep 6
if ($run.HasExited) { throw "the game ended by itself, with $($run.ExitCode)" }
$run.Refresh()
"Its window is called '$($run.MainWindowTitle)'."
if ($run.MainWindowTitle -ne 'Moths') { throw 'there is no window with this name' }
$run.Kill()
