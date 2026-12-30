@echo off
setlocal
cd /d "%~dp0studio"
if not exist node_modules (
  echo Dependances absentes : lancez d'abord install.bat
  pause
  exit /b 1
)
call npm run build
if errorlevel 1 (
  echo Echec du build.
  pause
  exit /b 1
)
echo.
echo Build termine : studio\dist
pause
