param([switch]$Startup, [switch]$Diagnostic)
$ErrorActionPreference = 'Stop'
trap {
    $logDir = Join-Path $env:LOCALAPPDATA 'Pulpit4'
    New-Item -ItemType Directory -Force $logDir | Out-Null
    Add-Content -LiteralPath (Join-Path $logDir 'usb-error.log') -Value ("$(Get-Date -Format s) " + $_.Exception.Message)
    if ($Diagnostic) { Write-Host $_.Exception.Message -ForegroundColor Red }
    else { (New-Object -ComObject WScript.Shell).Popup($_.Exception.Message,0,'Pulpit 4 USB',16) | Out-Null }
    exit 1
}
if ($Startup) {
    $shortcut = Join-Path ([Environment]::GetFolderPath('Startup')) 'Pulpit 4 USB.lnk'
    if (Test-Path $shortcut) {
        Remove-Item -LiteralPath $shortcut
        Write-Host 'Autostart wylaczony.'
    } else {
        $shell = New-Object -ComObject WScript.Shell
        $link = $shell.CreateShortcut($shortcut)
        $link.TargetPath = Join-Path $PSScriptRoot 'Pulpit4.exe'
        $link.WorkingDirectory = $PSScriptRoot
        $link.Arguments = '--start-usb --quiet'
        $link.WindowStyle = 1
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
        $answer = (New-Object -ComObject WScript.Shell).Popup('Pobrac Android SDK Platform-Tools od Google do profilu Windows?',0,'Pulpit 4 USB',36)
        if ($answer -ne 6) { exit 1 }
        New-Item -ItemType Directory -Force $install | Out-Null
        $zip = Join-Path $install 'platform-tools.zip'
        Invoke-WebRequest 'https://dl.google.com/android/repository/platform-tools_r37.0.4-win.zip' -UseBasicParsing -OutFile $zip
        if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne '03970B47FA3FA4115287C1ED1A47226BBEE4D7AF467ABF42B31DDCDBAC02722A') { throw 'Nieprawidlowa suma kontrolna Platform-Tools.' }
        Expand-Archive -LiteralPath $zip -DestinationPath $install -Force
        Remove-Item -LiteralPath $zip
    }
}
& (Join-Path $PSScriptRoot 'Zatrzymaj.ps1') -OlderOnly
$mutex = New-Object Threading.Mutex($false,'Local\Pulpit4USB')
try { $owned = $mutex.WaitOne(3500) } catch [Threading.AbandonedMutexException] { $owned=$true }
if (!$owned) {
    try {
        $request = [Threading.EventWaitHandle]::OpenExisting('Local\Pulpit4UsbReconnect')
        try { $request.Set() | Out-Null } finally { $request.Dispose() }
        Write-Host 'Panel juz dziala. Wyslano polecenie ponownego otwarcia na telefonie.'
    } catch [Threading.WaitHandleCannotBeOpenedException] {
        $message = 'Dziala inna instancja panelu bez funkcji ponownego otwarcia. Sprawdz STATUS-USB.cmd.'
        if ($Diagnostic) { Write-Host $message } else { (New-Object -ComObject WScript.Shell).Popup($message,0,'Pulpit 4 USB',48) | Out-Null }
    }
    exit 0
}
$request = New-Object Threading.EventWaitHandle($false,[Threading.EventResetMode]::AutoReset,'Local\Pulpit4UsbReconnect')
$stopSignal = New-Object Threading.EventWaitHandle($false,[Threading.EventResetMode]::ManualReset,'Local\Pulpit4UsbStop')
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
            Invoke-RestMethod -UseBasicParsing ($url+'api/ready') -Headers @{Authorization=('Bearer '+$env:PULPIT4_SESSION)} -TimeoutSec 2 | Out-Null
            $ready=$true;break
        } catch { Start-Sleep -Milliseconds 500 }
        if ($client.HasExited) { break }
    }
    if (!$ready) { throw 'Program Windows nie uruchomil portu USB 43871. Sprawdz usb-error.log w %LOCALAPPDATA%\Pulpit4.' }
    Write-Host 'Podlacz jeden odblokowany telefon Android kablem danych. Zezwol na debugowanie USB.'
    Write-Host 'Zostaw to okno uruchomione. Ctrl+C zatrzymuje polaczenie.'
    $last = ''
    $attempt = 0
    $headers = @{ Authorization = 'Bearer '+$env:PULPIT4_SESSION }
    function Get-PanelConfirmation {
        $state = Invoke-RestMethod -UseBasicParsing ($url+'api/display') -Headers $headers -TimeoutSec 3
        return $state.generation
    }
    function Write-PanelStatus([string]$message) {
        Write-Host $message
        $logDir = Join-Path $env:LOCALAPPDATA 'Pulpit4'
        New-Item -ItemType Directory -Force $logDir | Out-Null
        Set-Content -LiteralPath (Join-Path $logDir 'usb-status.txt') -Value ("$(Get-Date -Format s) " + $message)
    }
    Write-PanelStatus 'Komputer gotowy. Szukam telefonu USB...'
    $waiting = $false
    while (!$client.HasExited -and !$stopSignal.WaitOne(0)) {
        if ($request.WaitOne(0)) { $last = ''; $attempt = 0; $waiting = $false }
        $devices = @(& $adb devices | Where-Object { $_ -match '\s+(device|unauthorized|offline)\s*$' })
        if ($devices.Count -eq 0 -or !($devices -match '\s+device\s*$')) {
            if (!$waiting) {
                if ($devices -match 'unauthorized') { Write-PanelStatus 'Odblokuj telefon i zezwol na debugowanie USB.' }
                else { Write-PanelStatus 'Oczekiwanie na telefon USB.' }
                $waiting = $true
            }
            $last = ''; $attempt = 0
            if ($stopSignal.WaitOne(2000)) { break }
            continue
        }
        $waiting = $false
        $serial = & $adb -d get-serialno
        if ($LASTEXITCODE -ne 0 -or !$serial -or $serial -eq 'unknown') {
            if ($stopSignal.WaitOne(2000)) { break }
            continue
        }
        $routes = (& $adb -d reverse --list) -join ' '
        if ($serial -ne $last -or $routes -notmatch 'tcp:43871\s+tcp:43871') {
            $attempt++
            if ($attempt -gt 1) { & $adb -d reverse --remove tcp:43871 | Out-Null }
            & $adb -d reverse tcp:43871 tcp:43871 | Out-Null
            if ($LASTEXITCODE -ne 0) {
                if ($attempt -ge 3) { throw 'ADB nie moze zestawic polaczenia USB na porcie 43871.' }
                if ($stopSignal.WaitOne(1500)) { break }
                continue
            }
            # Version 6 stores Messenger previews in private local history.
            $packages = & $adb -d shell pm list packages --user current pl.pulpit4.panel
            if ($LASTEXITCODE -ne 0) {
                $packages = & $adb -d shell pm list packages pl.pulpit4.panel
                if ($LASTEXITCODE -ne 0) { throw 'Android nie udostepnil listy aplikacji. Odblokuj telefon i ponow start.' }
            }
            $present = ($packages -join " ") -match '(?:^|\s)package:pl\.pulpit4\.panel(?:\s|$)'
            $update = $false
            if ($present) {
                $detail = (& $adb -d shell dumpsys package pl.pulpit4.panel) -join ' '
                if ($LASTEXITCODE -eq 0 -and $detail -match '\bversionCode=(\d+)') {
                    $update = [long]$Matches[1] -lt 6
                }
            }
            if (!$present -or $update) {
                $apk = Join-Path $PSScriptRoot 'Pulpit4.apk'
                Write-PanelStatus 'Instalacja lub aktualizacja panelu. Sprawdz, czy Android pyta o zgode.'
                $installResult = & {
                    $ErrorActionPreference = 'Continue'
                    $output = & $adb -d install --no-streaming -r $apk 2>&1
                    [PSCustomObject]@{ ExitCode = $LASTEXITCODE; Message = ($output -join ' ') }
                }
                if ($installResult.ExitCode -ne 0 -or $installResult.Message -match 'Failure \[') {
                    $reason = $installResult.Message
                    if ($reason -match '(INSTALL_(?:FAILED|PARSE_FAILED)_[A-Z0-9_]+)') {
                        $reason = $Matches[1]
                    }
                    $hint = switch -Regex ($reason) {
                        'INSUFFICIENT_STORAGE' { 'Zwolnij miejsce na telefonie.'; break }
                        'USER_RESTRICTED|ABORTED|CANCELED' { 'Sprawdz komunikat o instalacji na odblokowanym telefonie.'; break }
                        'UPDATE_INCOMPATIBLE' { 'Zainstalowana aplikacja ma inny podpis.'; break }
                        default { 'Instalacja na Androidzie nie powiodla sie.' }
                    }
                    if (!$present) { throw "$hint ADB: $reason" }
                    Write-PanelStatus "$hint ADB: $reason. Uruchamiam dotychczasowa wersje."

                }
            }
            $before = Get-PanelConfirmation
            Write-PanelStatus "Otwieranie panelu na telefonie, proba $attempt."
            $result = (& $adb -d shell am start -S -W -n pl.pulpit4.panel/.Panel --es session $env:PULPIT4_SESSION) -join ' '
            $last = ''
            if ($LASTEXITCODE -eq 0 -and $result -notmatch 'Error:|Exception|Status: timeout') {
                for ($i=0; $i -lt 24; $i++) {
                    if ($stopSignal.WaitOne(500) -or $client.HasExited) { break }
                    if ((Get-PanelConfirmation) -gt $before) {
                        $last = $serial
                        $attempt = 0
                        Write-PanelStatus 'Telefon potwierdzil zaladowanie panelu USB.'
                        break
                    }
                }
            }
            if (!$last -and $attempt -ge 3 -and !$stopSignal.WaitOne(0)) {
                Write-PanelStatus 'Brak potwierdzenia z telefonu. Panel czeka na ponowne otwarcie lub podlaczenie kabla.'
                (New-Object -ComObject WScript.Shell).Popup('Windows dziala, ale telefon nie potwierdzil wyswietlenia panelu. Odblokuj telefon i wybierz Uruchom panel.',8,'Pulpit 4 USB',48) | Out-Null
                $last = $serial
                $attempt = 0
            }
        }
        if ($stopSignal.WaitOne(2000)) { break }
    }
} finally {
    if($client -and !$client.HasExited){Stop-Process -Id $client.Id}
    Remove-Item Env:PULPIT4_SESSION -ErrorAction SilentlyContinue
    $stopSignal.Dispose()
    $request.Dispose()
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
