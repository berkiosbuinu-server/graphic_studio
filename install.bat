@echo off
setlocal
cd /d "%~dp0studio"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Installez Node.js 22 LTS : https://nodejs.org
  pause
  exit /b 1
)
call npm install
if errorlevel 1 (
  echo Echec de npm install.
  pause
  exit /b 1
)
echo.
echo Installation terminee. Lancez start.bat pour ouvrir le Studio.
pause
