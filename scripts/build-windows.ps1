$ErrorActionPreference = "Stop"

function Invoke-Step {
  param(
    [string]$Label,
    [scriptblock]$Command
  )
  Write-Host $Label
  & $Command
  if ($LASTEXITCODE -ne 0) {
    throw "Step failed with exit code ${LASTEXITCODE}: $Label"
  }
}

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "  DAYMARK Windows Desktop Build Script" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js 22+ is required. Install from https://nodejs.org/"
}

$nodeMajor = [int]((node -v).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 22) {
  Write-Warning "Node.js 22+ is recommended for built-in node:sqlite support (found v$nodeMajor)."
}

Invoke-Step "[1/4] Installing project dependencies..." { npm install }
Invoke-Step "[2/4] Ensuring Electron (35+) and electron-builder are installed..." { npm install --no-save electron@^35.0.0 electron-builder@^25.1.8 }
Invoke-Step "[3/4] Running unit tests..." { npm test }
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
Invoke-Step "[4/4] Building Windows NSIS installer and portable executable..." { npm run build:win }

if (-not (Test-Path ".\release")) {
  throw "Expected ./release folder was not created."
}

Write-Host ""
Write-Host "Build complete. Output files in ./release:" -ForegroundColor Green
Get-ChildItem ".\release" -File | Select-Object Name, Length
