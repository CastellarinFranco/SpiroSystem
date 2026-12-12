$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $repoRoot 'elsistema\backend'
$frontendDir = Join-Path $repoRoot 'elsistema\frontend'

function Test-PortListening {
  param([int]$Port)
  $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return $null -ne $conn
}

Write-Host 'Iniciando SPIRO 3D (SpiroSystem)...' -ForegroundColor Yellow

if (-not (Test-PortListening -Port 8080)) {
  Write-Host 'Levantando backend (puerto 8080)...'
  Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', 'gradlew.bat bootRun' `
    -WorkingDirectory $backendDir `
    -WindowStyle Minimized | Out-Null
} else {
  Write-Host 'Backend ya esta corriendo en el puerto 8080.'
}

if (-not (Test-Path (Join-Path $frontendDir 'node_modules'))) {
  Write-Host 'Instalando dependencias del frontend (primera vez)...'
  Push-Location $frontendDir
  cmd.exe /c 'npm install'
  Pop-Location
}

if (-not (Test-PortListening -Port 5173)) {
  Write-Host 'Levantando frontend (puerto 5173)...'
  Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', 'npm run dev' `
    -WorkingDirectory $frontendDir `
    -WindowStyle Minimized | Out-Null
} else {
  Write-Host 'Frontend ya esta corriendo en el puerto 5173.'
}

Write-Host 'Esperando que la API y la web esten listas...'
$maxAttempts = 60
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

Start-Process 'http://localhost:5173'

if ($backendReady -and $frontendReady) {
  Write-Host 'SPIRO 3D listo en http://localhost:5173' -ForegroundColor Green
} else {
  Write-Host 'Se abrio http://localhost:5173 (el backend puede tardar unos segundos mas en responder).' -ForegroundColor Yellow
}
