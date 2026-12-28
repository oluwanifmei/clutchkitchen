$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$node = (Get-Command node.exe).Source
$name = 'Clutch Kitchen Daily Backup'
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
if (!(Test-Path -LiteralPath "$root\backend\.env.local")) { throw 'Backend configuration missing' }
$local = [Environment]::GetFolderPath('LocalApplicationData')
if (!(Test-Path -LiteralPath "$local\ClutchKitchen\recovery.key")) { throw 'Run a manual backup first' }
Add-Type -AssemblyName System.Security
$key = [IO.File]::ReadAllBytes("$local\ClutchKitchen\recovery.key")
if ($key.Length -ne 32) { throw 'Invalid recovery key' }
$protected = [Security.Cryptography.ProtectedData]::Protect($key,$null,'CurrentUser')
[IO.File]::WriteAllBytes("$HOME\.clutch-backup.dpapi",$protected)
$action = New-ScheduledTaskAction -Execute $node -WorkingDirectory $root -Argument '--env-file=backend/.env.local backend/scripts/daily-backup.js'
$trigger = New-ScheduledTaskTrigger -Daily -At '23:00'
# Midnight in Ibadan, independent of daylight saving on the laptop.
$trigger.StartBoundary = [DateTime]::UtcNow.Date.AddHours(23).ToString("yyyy-MM-dd'T'HH:mm:ss'Z'")
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 30) -ExecutionTimeLimit (New-TimeSpan -Hours 3)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Encrypted Clutch Kitchen database and media backup with recovery verification' -Force
