$credential=Import-Clixml (Join-Path $PSScriptRoot '.env.admin.xml')
Set-Clipboard -Value $credential.GetNetworkCredential().Password
Write-Host 'Admin password copied. Clear your clipboard after use.'
