# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# What it takes to build and ship programs of playlet.desktop on Windows, on x86-64.
#
#   windows.ps1 -Libraries DIR
#       Fetches SDL 3 and ANGLE. DIR\lib has what the linker needs: add it to $env:LIB, in Visual
#       Studio's "x64 Native Tools" prompt. DIR\bin has what goes next to the program, with licences.
#       That is also Visual Studio's runtime library, which many computers have, but not all.
#   windows.ps1 -NoConsole GAME.exe
#       Marks a program as one with a window, so that Windows doesn't open a console for it.
#   windows.ps1 -Check DIR
#       Says no if a program or library in a folder needs a runtime library that isn't next to it. It
#       would start on the computer of a developer, who has them all.
param([string]$Libraries, [string]$NoConsole, [string]$Check)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$SDL = '3.4.22'
$SDL_SHA256 = '8e2abf2c6a0d91593b1cc9af6da5368f916da7fc8defae1bb1921247ba30954b'
# ANGLE itself offers no programs, only source. These are built from it every week.
$ANGLE = '2026-12-20'
$ANGLE_SHA256 = 'a67ec3abdb4bdc9d08c137d1422db0b7432556814c52667cdd7fbeea3e17698a'

function Get-Archive([string]$Url, [string]$Sha256, [string]$To) {
    $zip = "$To.zip"
    Invoke-WebRequest -Uri $Url -OutFile $zip -MaximumRetryCount 3 -RetryIntervalSec 5
    $found = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
    if ($found -ne $Sha256) { throw "$Url has changed: its SHA-256 is $found" }
    Expand-Archive -LiteralPath $zip -DestinationPath $To -Force
    Remove-Item -LiteralPath $zip
}

if ($Libraries) {
    New-Item -ItemType Directory -Force "$Libraries\lib", "$Libraries\bin", "$Libraries\from" | Out-Null
    Get-Archive "https://github.com/libsdl-org/SDL/releases/download/release-$SDL/SDL3-devel-$SDL-VC.zip" $SDL_SHA256 "$Libraries\from\sdl"
    Get-Archive "https://github.com/mmozeiko/build-angle/releases/download/$ANGLE/angle-x64-$ANGLE.zip" $ANGLE_SHA256 "$Libraries\from\angle"
    $sdl = "$Libraries\from\sdl\SDL3-$SDL\lib\x64"
    $angle = "$Libraries\from\angle\angle-x64"
    Copy-Item "$sdl\SDL3.lib", "$angle\lib\libGLESv2.dll.lib" "$Libraries\lib"
    # ANGLE also needs d3dcompiler_47.dll, which is a part of Windows 10 and 11.
    Copy-Item "$sdl\SDL3.dll", "$angle\bin\libEGL.dll", "$angle\bin\libGLESv2.dll" "$Libraries\bin"
    $vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    $runtime = Get-ChildItem "$vs\VC\Redist\MSVC\*\x64\Microsoft.VC*.CRT\vcruntime140.dll" | Sort-Object { $_.VersionInfo.FileVersionRaw } | Select-Object -Last 1
    if (-not $runtime) { throw "Visual Studio has no vcruntime140.dll to give away in $vs" }
    Copy-Item $runtime "$Libraries\bin"
    New-Item -ItemType Directory -Force "$Libraries\bin\licenses" | Out-Null
    Copy-Item "$PSScriptRoot\licenses\*.txt" "$Libraries\bin\licenses"
    Remove-Item -Recurse -Force "$Libraries\from"
}

if ($NoConsole) {
    $path = (Resolve-Path -LiteralPath $NoConsole).Path
    $bytes = [IO.File]::ReadAllBytes($path)
    $header = [BitConverter]::ToInt32($bytes, 0x3c)
    if ([Text.Encoding]::ASCII.GetString($bytes, $header, 4) -ne "PE`0`0") { throw "$path is not a program for Windows" }
    # The field "Subsystem": 3 is for programs in a console, and 2 for those with a window.
    $at = $header + 24 + 68
    if ($bytes[$at] -ne 3 -and $bytes[$at] -ne 2) { throw "$path is for something else than a console or a window" }
    $bytes[$at] = 2
    [IO.File]::WriteAllBytes($path, $bytes)
}

if ($Check) {
    $missing = foreach ($file in Get-ChildItem "$Check\*" -Include *.exe, *.dll) {
        $text = [Text.Encoding]::Latin1.GetString([IO.File]::ReadAllBytes($file.FullName))
        foreach ($m in [regex]::Matches($text, '(?i)\b(vcruntime|msvcp|concrt|vcomp|vccorlib|SDL3|libEGL|libGLESv2)[\w]*\.dll\b')) {
            if (-not (Test-Path "$Check\$($m.Value)")) { "$($file.Name) needs $($m.Value)" }
        }
    }
    if ($missing) { throw ($missing | Select-Object -Unique | Join-String -Separator '; ') }
}
