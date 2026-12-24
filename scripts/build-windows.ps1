$ErrorActionPreference = "Stop"

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "  DAYMARK Windows Desktop Build Script" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js 22+ is required. Install from https://nodejs.org/"
}

$nodeMajor = [int]((node -v).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 22) {
  Write-Warning "Node.js 22+ is recommended for built-in node:sqlite support (found v$nodeMajor)."
}

Write-Host "[1/4] Installing project dependencies..."
npm install

Write-Host "[2/4] Ensuring Electron (35+) and electron-builder are installed..."
npm install -D electron@^35.0.0 electron-builder@^25.0.0

Write-Host "[3/4] Running unit tests..."
npm test

Write-Host "[4/4] Building Windows NSIS installer and portable executable..."
npm run build:win

Write-Host ""
Write-Host "Build complete. Look inside ./release for DAYMARK Setup .exe and portable .exe." -ForegroundColor Green
