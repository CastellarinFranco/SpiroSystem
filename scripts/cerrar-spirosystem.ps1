$ErrorActionPreference = 'SilentlyContinue'

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $repoRoot 'elsistema\backend'
$repoPattern = [regex]::Escape($repoRoot)

$allProcs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue
$procById = @{}
foreach ($p in $allProcs) {
  $procById[[int]$p.ProcessId] = $p
}

$ancestorIds = @{}
$cursorPid = $PID
while ($procById.ContainsKey($cursorPid)) {
  $ancestorIds[$cursorPid] = $true
  $parentPid = [int]$procById[$cursorPid].ParentProcessId
  if ($parentPid -le 0 -or $ancestorIds.ContainsKey($parentPid)) {
    break
  }
  $cursorPid = $parentPid
}

function Test-IsSpiroProcess {
  param([int]$TargetPid)
  $curr = $TargetPid
  for ($depth = 0; $depth -lt 4; $depth++) {
    if (-not $procById.ContainsKey($curr)) {
      return $false
    }
    $cmd = $procById[$curr].CommandLine
    if ($cmd -and ($cmd -match $repoPattern -or $cmd -match 'spiro-system|spirosystem')) {
      return $true
    }
    $parent = [int]$procById[$curr].ParentProcessId
    if ($parent -le 0) {
      break
    }
    $curr = $parent
  }
  return $false
}

function Stop-ProcessTree {
  param([int]$TargetPid)
  if ($TargetPid -le 0 -or $ancestorIds.ContainsKey($TargetPid)) {
    return
  }
  & taskkill.exe /PID $TargetPid /T /F 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Stop-Process -Id $TargetPid -Force -ErrorAction SilentlyContinue
  }
}

# 1. Detener procesos del repositorio aun en ventana de arranque
foreach ($p in $allProcs) {
  $procId = [int]$p.ProcessId
  if ($ancestorIds.ContainsKey($procId)) {
    continue
  }
  if ($p.Name -in @('java.exe', 'javaw.exe', 'node.exe', 'cmd.exe', 'gradle.exe') -and (Test-IsSpiroProcess -TargetPid $procId)) {
    Stop-ProcessTree -TargetPid $procId
  }
}

# 2. Verificar puertos 8080 y 5173 y detener solo si pertenecen a SpiroSystem
8080, 5173 | ForEach-Object {
  $port = $_
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique |
    ForEach-Object {
      $procId = [int]$_
      if ($procId -gt 0 -and -not $ancestorIds.ContainsKey($procId)) {
        $known = $procById.ContainsKey($procId)
        if (-not $known -or (Test-IsSpiroProcess -TargetPid $procId) -or -not $procById[$procId].CommandLine) {
          Stop-ProcessTree -TargetPid $procId
        } else {
          Write-Host "Puerto $port ocupado por otro proceso no perteneciente a SpiroSystem (PID $procId); no se detuvo." -ForegroundColor Yellow
        }
      }
    }
}

$gradlew = Join-Path $backendDir 'gradlew.bat'
if (Test-Path $gradlew) {
  Push-Location $backendDir
  & $gradlew --stop 2>$null | Out-Null
  Pop-Location
}
