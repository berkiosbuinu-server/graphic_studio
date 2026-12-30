@echo off
setlocal
cd /d "%~dp0studio"
echo === Tests unitaires ===
call npm test
if errorlevel 1 (
  echo Des tests ont echoue.
  pause
  exit /b 1
)
if exist node_modules (
  echo === Verification TypeScript ===
  call npm run typecheck
  if errorlevel 1 (
    echo Erreurs TypeScript.
    pause
    exit /b 1
  )
) else (
  echo Verification TypeScript ignoree : lancez install.bat d'abord.
)
echo.
echo Tout est OK.
pause
