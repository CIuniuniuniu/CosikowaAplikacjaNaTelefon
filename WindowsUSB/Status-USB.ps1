$ErrorActionPreference = 'Stop'
Write-Host 'Pulpit 4 - diagnostyka USB'
foreach ($name in 'Pulpit4.exe','Pulpit4.dll','Panel-USB.ps1','Pulpit4.apk','Usb\index.html') {
    if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot $name))) { Write-Host "Brak pliku: $name. Rozpakuj caly ZIP." }
}
$listener = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
    Where-Object { $_.Port -eq 43871 }
if ($listener) { Write-Host 'Port panelu 43871: zajety.' } else { Write-Host 'Port panelu 43871: brak nasluchu.' }
$hosts = Get-CimInstance Win32_Process -Filter "Name='Pulpit4.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match '\s--usb(?:\s|$)' }
if ($hosts) { $hosts | ForEach-Object { Write-Host "Host USB: PID $($_.ProcessId) $($_.ExecutablePath)" } }
else { Write-Host 'Host USB: nie wykryto.' }
$adb = Join-Path $env:LOCALAPPDATA 'Pulpit4\android\platform-tools\adb.exe'
if (!(Test-Path $adb)) { $adb = (Get-Command adb.exe -CommandType Application -ErrorAction SilentlyContinue).Source }
if ($adb) {
    $devices = @(& $adb devices | Select-Object -Skip 1 | Where-Object { $_.Trim() })
    if ($devices) { $devices | ForEach-Object { Write-Host ('Stan urzadzenia ADB: '+(($_ -split '\s+')[1])) } }
    else { Write-Host 'ADB: brak telefonu. Sprawdz kabel danych i debugowanie USB.' }
} else { Write-Host 'ADB: nie znaleziono narzedzi platform-tools.' }
$log = Join-Path $env:LOCALAPPDATA 'Pulpit4\usb-error.log'
if (Test-Path $log) { Write-Host 'Ostatnie zapisane bledy (sprawdz date):'; Get-Content -LiteralPath $log -Tail 4 }

$statusFile = Join-Path $env:LOCALAPPDATA 'Pulpit4\usb-status.txt'
if (Test-Path $statusFile) { Get-Content -LiteralPath $statusFile }
