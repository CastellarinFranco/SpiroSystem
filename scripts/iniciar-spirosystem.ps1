$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $repoRoot 'elsistema\backend'
$frontendDir = Join-Path $repoRoot 'elsistema\frontend'
$logsDir = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

$startedProcs = @()

function Test-PortListening {
  param([int]$Port)
  $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return $null -ne $conn
}

function Test-BackendHealth {
  try {
    $health = Invoke-RestMethod -Uri 'http://localhost:8080/api/v1/health' -TimeoutSec 2 -ErrorAction Stop
    return $health.status -eq 'UP'
  } catch {
    return $false
  }
}

function Stop-StartedProcesses {
  foreach ($proc in $startedProcs) {
    if ($null -ne $proc -and -not $proc.HasExited) {
      & taskkill.exe /PID $proc.Id /T /F 2>$null | Out-Null
    }
  }
}

function Show-LogTail {
  param([string]$LogPath)
  if (Test-Path $LogPath) {
    Write-Host "--- Ultimas lineas de $LogPath ---" -ForegroundColor DarkGray
    Get-Content -Path $LogPath -Tail 15 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_ }
  }
}

Write-Host 'Iniciando SPIRO 3D (SpiroSystem)...' -ForegroundColor Yellow

$backendProc = $null
$frontendProc = $null
$backendReady = $false
$frontendReady = $false

# Backend y frontend corren ocultos: los logs quedan en scripts\logs\*.log
if (-not (Test-PortListening -Port 8080)) {
  Write-Host 'Levantando backend (puerto 8080)...'
  $backendProc = Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "gradlew.bat --no-daemon bootRun > `"$logsDir\backend.log`" 2>&1" `
    -WorkingDirectory $backendDir `
    -WindowStyle Hidden `
    -PassThru
  $startedProcs += $backendProc
} elseif (Test-BackendHealth) {
  Write-Host 'Backend de SpiroSystem ya esta corriendo en el puerto 8080.'
  $backendReady = $true
} else {
  Write-Host 'El puerto 8080 esta ocupado por otro proceso que no responde como SpiroSystem.' -ForegroundColor Red
  Read-Host 'Presiona Enter para cerrar esta ventana'
  exit 1
}

if (-not (Test-Path (Join-Path $frontendDir 'node_modules'))) {
  Write-Host 'Instalando dependencias del frontend (primera vez, puede tardar)...'
  $npmInstallProc = Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "npm install > `"$logsDir\npm-install.log`" 2>&1" `
    -WorkingDirectory $frontendDir `
    -WindowStyle Hidden `
    -Wait `
    -PassThru
  if ($npmInstallProc.ExitCode -ne 0) {
    Write-Host "Fallo npm install (codigo $($npmInstallProc.ExitCode))." -ForegroundColor Red
    Show-LogTail -LogPath (Join-Path $logsDir 'npm-install.log')
    Stop-StartedProcesses
    Read-Host 'Presiona Enter para cerrar esta ventana'
    exit 1
  }
}

if (-not (Test-PortListening -Port 5173)) {
  Write-Host 'Levantando frontend (puerto 5173)...'
  $frontendProc = Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "npm run dev > `"$logsDir\frontend.log`" 2>&1" `
    -WorkingDirectory $frontendDir `
    -WindowStyle Hidden `
    -PassThru
  $startedProcs += $frontendProc
} else {
  Write-Host 'Frontend ya esta corriendo en el puerto 5173.'
  $frontendReady = $true
}

Write-Host 'Esperando que la API y la web esten listas...'
$maxAttempts = 90
$abortedEarly = $false

for ($i = 1; $i -le $maxAttempts; $i++) {
  if (-not $backendReady) {
    if ($null -ne $backendProc -and $backendProc.HasExited) {
      Write-Host "El backend se detuvo inesperadamente (codigo $($backendProc.ExitCode))." -ForegroundColor Red
      Show-LogTail -LogPath (Join-Path $logsDir 'backend.log')
      $abortedEarly = $true
      break
    }
    if (Test-BackendHealth) {
      $backendReady = $true
    }
  }

  if (-not $frontendReady) {
    if ($null -ne $frontendProc -and $frontendProc.HasExited) {
      Write-Host "El frontend se detuvo inesperadamente (codigo $($frontendProc.ExitCode))." -ForegroundColor Red
      Show-LogTail -LogPath (Join-Path $logsDir 'frontend.log')
      $abortedEarly = $true
      break
    }
    $frontendReady = Test-PortListening -Port 5173
  }

  if ($backendReady -and $frontendReady) {
    break
  }

  Start-Sleep -Seconds 1
}

if ($backendReady -and $frontendReady) {
  Write-Host 'SPIRO 3D listo. Abriendo el navegador...' -ForegroundColor Green
  Start-Process 'http://localhost:5173'
  Start-Sleep -Seconds 1
  # Al terminar el script, esta ventana se cierra sola.
} else {
  if (-not $abortedEarly) {
    Write-Host 'SPIRO 3D no pudo iniciar a tiempo.' -ForegroundColor Red
  }
  Stop-StartedProcesses
  Write-Host "Revisa los logs en: $logsDir"
  Read-Host 'Presiona Enter para cerrar esta ventana'
  exit 1
}
