$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $repoRoot 'elsistema\backend'
$frontendDir = Join-Path $repoRoot 'elsistema\frontend'
$logsDir = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

function Get-ConfiguredServerPort {
  $defaultPort = 8080
  foreach ($envPath in @(
    (Join-Path $repoRoot '.env'),
    (Join-Path $repoRoot '.env.local'),
    (Join-Path $backendDir '.env'),
    (Join-Path $backendDir '.env.local')
  )) {
    if (Test-Path $envPath) {
      foreach ($rawLine in (Get-Content -Path $envPath -ErrorAction SilentlyContinue)) {
        $line = $rawLine.Trim()
        if ($line -match '^SERVER_PORT\s*=\s*"?(\d+)"?$') {
          $parsed = [int]$matches[1]
          if ($parsed -gt 0 -and $parsed -le 65535) {
            $defaultPort = $parsed
          }
        }
      }
    }
  }
  return $defaultPort
}

$backendPort = Get-ConfiguredServerPort
$frontendPort = 5173
$startedProcs = @()

function Test-PortListening {
  param([int]$Port)
  $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return $null -ne $conn
}

function Test-BackendHealth {
  try {
    $health = Invoke-RestMethod -Uri "http://localhost:$backendPort/api/v1/health" -TimeoutSec 2 -ErrorAction Stop
    return $health.status -eq 'UP'
  } catch {
    return $false
  }
}

function Test-FrontendReady {
  try {
    $resp = Invoke-WebRequest -Uri "http://localhost:$frontendPort" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    return $resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400
  } catch {
    return $false
  }
}

function Stop-StartedProcesses {
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    foreach ($proc in $startedProcs) {
      if ($null -ne $proc -and -not $proc.HasExited) {
        & taskkill.exe /PID $proc.Id /T /F 2>$null | Out-Null
      }
    }
  } finally {
    $ErrorActionPreference = $prevEap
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
if (-not (Test-PortListening -Port $backendPort)) {
  Write-Host "Levantando backend (puerto $backendPort)..."
  $backendProc = Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "gradlew.bat --no-daemon bootRun > `"$logsDir\backend.log`" 2>&1" `
    -WorkingDirectory $backendDir `
    -WindowStyle Hidden `
    -PassThru
  $startedProcs += $backendProc
} elseif (Test-BackendHealth) {
  Write-Host "Backend de SpiroSystem ya esta corriendo en el puerto $backendPort."
  $backendReady = $true
} else {
  Write-Host "El puerto $backendPort esta ocupado por otro proceso que no responde como SpiroSystem." -ForegroundColor Red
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

if (-not (Test-PortListening -Port $frontendPort)) {
  Write-Host "Levantando frontend (puerto $frontendPort)..."
  $frontendProc = Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "npm run dev > `"$logsDir\frontend.log`" 2>&1" `
    -WorkingDirectory $frontendDir `
    -WindowStyle Hidden `
    -PassThru
  $startedProcs += $frontendProc
} elseif (Test-FrontendReady) {
  Write-Host "Frontend ya esta corriendo en el puerto $frontendPort."
  $frontendReady = $true
} else {
  Write-Host "El puerto $frontendPort esta ocupado por otro proceso que no responde HTTP." -ForegroundColor Red
  Stop-StartedProcesses
  Read-Host 'Presiona Enter para cerrar esta ventana'
  exit 1
}

Write-Host 'Esperando que la API y la web esten listas...'
$maxAttempts = 180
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
    $frontendReady = Test-FrontendReady
  }

  if ($backendReady -and $frontendReady) {
    break
  }

  Start-Sleep -Seconds 1
}

if ($backendReady -and $frontendReady) {
  Write-Host 'SPIRO 3D listo. Abriendo el navegador...' -ForegroundColor Green
  Start-Process "http://localhost:$frontendPort"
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
