param([switch]$Startup)
$ErrorActionPreference = 'Stop'
if ($Startup) {
    $shortcut = Join-Path ([Environment]::GetFolderPath('Startup')) 'Pulpit 4 USB.lnk'
    if (Test-Path $shortcut) {
        Remove-Item -LiteralPath $shortcut
        Write-Host 'Autostart wylaczony.'
    } else {
        $shell = New-Object -ComObject WScript.Shell
        $link = $shell.CreateShortcut($shortcut)
        $link.TargetPath = Join-Path $PSScriptRoot 'START-USB.cmd'
        $link.WorkingDirectory = $PSScriptRoot
        $link.WindowStyle = 7
        $link.Save()
        Write-Host 'Panel uruchomi sie po zalogowaniu do Windows.'
    }
    exit 0
}

$install = Join-Path $env:LOCALAPPDATA 'Pulpit4\android'
$adb = Join-Path $install 'platform-tools\adb.exe'
if (!(Test-Path $adb)) {
    $found = Get-Command adb.exe -CommandType Application -ErrorAction SilentlyContinue
    if ($found) { $adb = $found.Source }
    else {
        Write-Host 'Pierwsze uruchomienie wymaga Android SDK Platform-Tools od Google.'
        Write-Host 'Warunki Google: https://developer.android.com/tools/releases/platform-tools'
        if ((Read-Host 'Pobrac narzedzia Google do profilu Windows? [T/N]') -notmatch '^(t|y)$') { exit 1 }
        New-Item -ItemType Directory -Force $install | Out-Null
        $zip = Join-Path $install 'platform-tools.zip'
        Invoke-WebRequest 'https://dl.google.com/android/repository/platform-tools_r37.0.4-win.zip' -UseBasicParsing -OutFile $zip
        if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne '03970B47FA3FA4115287C1ED1A47226BBEE4D7AF467ABF42B31DDCDBAC02722A') { throw 'Nieprawidlowa suma kontrolna Platform-Tools.' }
        Expand-Archive -LiteralPath $zip -DestinationPath $install -Force
        Remove-Item -LiteralPath $zip
    }
}
$mutex = New-Object Threading.Mutex($false,'Local\Pulpit4USB')
try { $owned = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $owned=$true }
if (!$owned) { Write-Host 'Panel USB juz dziala.'; exit 0 }
$client = $null
try {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    $env:PULPIT4_SESSION = [BitConverter]::ToString($bytes).Replace('-','')
    $env:PULPIT4_PARENT = [string]$PID
    $client = Start-Process (Join-Path $PSScriptRoot 'Pulpit4.exe') -ArgumentList '--usb' -PassThru
    $url = 'http://127.0.0.1:43871/'
    $ready = $false
    for ($i=0;$i -lt 30;$i++) {
        try {
            Invoke-RestMethod ($url+'api/profiles') -Headers @{Authorization=('Bearer '+$env:PULPIT4_SESSION)} -TimeoutSec 2 | Out-Null
            $ready=$true;break
        } catch { Start-Sleep -Milliseconds 500 }
        if ($client.HasExited) { break }
    }
    if (!$ready) { throw 'Program Windows nie uruchomil portu USB 43871. Sprawdz okno aplikacji.' }
    Write-Host 'Podlacz jeden odblokowany telefon Android kablem danych. Zezwol na debugowanie USB.'
    Write-Host 'Zostaw to okno uruchomione. Ctrl+C zatrzymuje polaczenie.'
    $last = ''
    # ADB -d selects a physical USB transport and ignores network devices.
    while (!$client.HasExited) {
        $ErrorActionPreference='Continue'
        $serial = (& $adb -d get-serialno 2>$null)
        $ok = ($LASTEXITCODE -eq 0 -and $serial -and $serial -ne 'unknown')
        if ($ok) {
            $routes = (& $adb -d reverse --list 2>$null) -join ' '
            if ($serial -ne $last -or $routes -notmatch 'tcp:43871 tcp:43871') {
                & $adb -d reverse tcp:43871 tcp:43871 | Out-Null
                if ($LASTEXITCODE -eq 0) {
                    $apk = Join-Path $PSScriptRoot 'Pulpit4.apk'
                    $stamp = (Get-FileHash $apk -Algorithm SHA256).Hash
                    $installed = (& $adb -d shell pm path pl.pulpit4.panel 2>$null) -join ''
                    if ($installed -notmatch 'package:' -or $apkStamp -ne ($serial+$stamp)) {
                        & $adb -d install -r $apk
                        if ($LASTEXITCODE -ne 0) { throw 'Android odrzucil instalacje Pulpit4.apk. Sprawdz komunikat na telefonie.' }
                        $apkStamp = $serial+$stamp
                    }
                    & $adb -d shell am start -n pl.pulpit4.panel/.Panel --es session $env:PULPIT4_SESSION 1>$null
                    if($LASTEXITCODE -eq 0){$last=$serial;Write-Host 'Panel USB polaczony.'}
                }
            }
        } else { $last='' }
        $ErrorActionPreference='Stop'
        Start-Sleep -Seconds 2
    }
} finally {
    if($client -and !$client.HasExited){Stop-Process -Id $client.Id}
    Remove-Item Env:PULPIT4_SESSION -ErrorAction SilentlyContinue
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
