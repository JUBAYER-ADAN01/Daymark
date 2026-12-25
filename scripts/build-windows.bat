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

echo [2/4] Ensuring Electron (35+) and electron-builder are installed...
call npm install --no-save electron@^35.0.0 electron-builder@^25.1.8
if errorlevel 1 exit /b 1

echo [3/4] Running unit tests...
call npm test
if errorlevel 1 exit /b 1

echo [4/4] Building Windows installer and portable executable...
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run build:win
if errorlevel 1 exit /b 1

if not exist "release" (
  echo Error: Expected release\ folder was not created.
  exit /b 1
)

echo.
echo Build complete! Output files are located in the "release\" folder.
dir /b release
endlocal
