@echo off
setlocal
cd /d "%~dp0"

if not exist "dist\index.html" (
  echo Building production bundle...
  call npm run build
  if errorlevel 1 (
    echo Build failed.
    pause
    exit /b 1
  )
)

echo Starting other half offline server on http://localhost:4173 ...
node server.mjs --open
pause
