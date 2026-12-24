@echo off
setlocal
echo =========================================
echo   DAYMARK Windows Desktop Build Script
echo =========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Error: Node.js 22+ is required. Install from https://nodejs.org/
  exit /b 1
)

echo [1/4] Installing dependencies...
call npm install
if errorlevel 1 exit /b 1

echo [2/4] Ensuring Electron and electron-builder are installed...
call npm install -D electron electron-builder
if errorlevel 1 exit /b 1

echo [3/4] Running unit tests...
call npm test
if errorlevel 1 exit /b 1

echo [4/4] Building Windows installer and portable executable...
call npm run build:win
if errorlevel 1 exit /b 1

echo.
echo Build complete! Output files are located in the "release\" folder.
endlocal
