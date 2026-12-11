param([switch]$OlderOnly)
if (!$OlderOnly) {
    try {
        $signal = [Threading.EventWaitHandle]::OpenExisting('Local\Pulpit4UsbStop')
        try { $signal.Set() | Out-Null } finally { $signal.Dispose() }
        return
    } catch [Threading.WaitHandleCannotBeOpenedException] {}
}
$session = (Get-Process -Id $PID).SessionId
# Also handle older panels started from an interactive shell with no -File argument.
$hosts = Get-CimInstance Win32_Process -Filter "Name='Pulpit4.exe'"
foreach ($panel in $hosts) {
    if ($panel.SessionId -ne $session -or !$panel.ExecutablePath -or $panel.CommandLine -notmatch '\s--usb(?:\s|$)') { continue }
    $root = [IO.Path]::GetDirectoryName($panel.ExecutablePath)
    if ($OlderOnly -and $root -eq $PSScriptRoot) { continue }
    if (!(Test-Path -LiteralPath (Join-Path $root 'Panel-USB.ps1'))) { continue }
    Stop-Process -Id $panel.ProcessId -ErrorAction SilentlyContinue
}
$controllers = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'"
foreach ($controller in $controllers) {
    if ($controller.SessionId -ne $session -or $controller.ProcessId -eq $PID) { continue }
    if ($controller.CommandLine -notmatch '(?i)-File\s+"([^"]+\\Panel-USB\.ps1)"') { continue }
    $root = Split-Path -LiteralPath $Matches[1]
    if ($OlderOnly -and $root -eq $PSScriptRoot) { continue }
    $exe = Join-Path $root 'Pulpit4.exe'
    if (!(Test-Path -LiteralPath $exe)) { continue }
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($controller.ProcessId) AND Name='Pulpit4.exe'"
    foreach ($child in $children) {
        if ($child.ExecutablePath -eq $exe -and $child.CommandLine -match '\s--usb(?:\s|$)') {
            Stop-Process -Id $child.ProcessId -ErrorAction SilentlyContinue
        }
    }
    Stop-Process -Id $controller.ProcessId -ErrorAction SilentlyContinue
}
