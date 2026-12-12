$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $repoRoot 'elsistema\backend'
$frontendDir = Join-Path $repoRoot 'elsistema\frontend'
$logsDir = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

function Test-PortListening {
  param([int]$Port)
  $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return $null -ne $conn
}

Write-Host 'Iniciando SPIRO 3D (SpiroSystem)...' -ForegroundColor Yellow

# Backend y frontend corren ocultos: los logs quedan en scripts\logs\*.log
if (-not (Test-PortListening -Port 8080)) {
  Write-Host 'Levantando backend (puerto 8080)...'
  Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "gradlew.bat bootRun > `"$logsDir\backend.log`" 2>&1" `
    -WorkingDirectory $backendDir `
    -WindowStyle Hidden | Out-Null
} else {
  Write-Host 'Backend ya esta corriendo en el puerto 8080.'
}

if (-not (Test-Path (Join-Path $frontendDir 'node_modules'))) {
  Write-Host 'Instalando dependencias del frontend (primera vez, puede tardar)...'
  Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "npm install > `"$logsDir\npm-install.log`" 2>&1" `
    -WorkingDirectory $frontendDir `
    -WindowStyle Hidden `
    -Wait | Out-Null
}

if (-not (Test-PortListening -Port 5173)) {
  Write-Host 'Levantando frontend (puerto 5173)...'
  Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "npm run dev > `"$logsDir\frontend.log`" 2>&1" `
    -WorkingDirectory $frontendDir `
    -WindowStyle Hidden | Out-Null
} else {
  Write-Host 'Frontend ya esta corriendo en el puerto 5173.'
}

Write-Host 'Esperando que la API y la web esten listas...'
$maxAttempts = 90
$backendReady = $false
$frontendReady = $false

for ($i = 1; $i -le $maxAttempts; $i++) {
  if (-not $backendReady) {
    try {
      $health = Invoke-RestMethod -Uri 'http://localhost:8080/api/v1/health' -TimeoutSec 2 -ErrorAction Stop
      if ($health.status -eq 'UP') {
        $backendReady = $true
      }
    } catch {
      # Aguardando arranque de Spring Boot
    }
  }

  if (-not $frontendReady) {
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
  Write-Host 'SPIRO 3D no pudo iniciar a tiempo.' -ForegroundColor Red
  Write-Host "Revisa los logs en: $logsDir"
  Read-Host 'Presiona Enter para cerrar esta ventana'
}
