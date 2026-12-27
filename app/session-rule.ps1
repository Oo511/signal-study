$ErrorActionPreference='Stop'
$rule = 'SignalStudy-' + [guid]::NewGuid().ToString('N')
try {
    New-NetFirewallRule -Name $rule -DisplayName 'Signal Study (temporary session)' -PolicyStore ActiveStore -Enabled True -Direction Inbound -Protocol TCP -LocalAddress $env:STUDY_IP -LocalPort $env:STUDY_PORT -RemoteAddress $env:STUDY_NET -Program $env:STUDY_EXE -Action Allow -Profile Any | Out-Null
    [Console]::WriteLine('READY')
    [Console]::Out.Flush()
    [void][Console]::ReadLine()
} catch {
    [Console]::WriteLine('ERROR')
} finally {
    Remove-NetFirewallRule -PolicyStore ActiveStore -Name $rule -ErrorAction SilentlyContinue
}
