$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$icoPath = Join-Path $PSScriptRoot 'spiro-dark.ico'
$startScript = Join-Path $PSScriptRoot 'iniciar-spirosystem.ps1'
$stopScript = Join-Path $PSScriptRoot 'cerrar-spirosystem.ps1'
$desktop = [Environment]::GetFolderPath('Desktop')

$wsh = New-Object -ComObject WScript.Shell

$startLnk = $wsh.CreateShortcut((Join-Path $desktop 'SpiroSystem.lnk'))
$startLnk.TargetPath = 'powershell.exe'
$startLnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$startScript`""
$startLnk.WorkingDirectory = $repoRoot
$startLnk.IconLocation = "$icoPath,0"
$startLnk.Description = 'Iniciar SPIRO 3D (SpiroSystem)'
$startLnk.Save()

$stopLnk = $wsh.CreateShortcut((Join-Path $desktop 'Cerrar SpiroSystem.lnk'))
$stopLnk.TargetPath = 'powershell.exe'
$stopLnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$stopScript`""
$stopLnk.WorkingDirectory = $repoRoot
$stopLnk.IconLocation = 'shell32.dll,27'
$stopLnk.Description = 'Cerrar SPIRO 3D (SpiroSystem)'
$stopLnk.Save()

Write-Host 'Accesos directos creados en el Escritorio.' -ForegroundColor Green
