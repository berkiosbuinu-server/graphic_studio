@echo off
setlocal EnableExtensions
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Installez Node.js 22 LTS : https://nodejs.org
  pause
  exit /b 1
)
if not exist "studio\node_modules" (
  echo Dependances du Studio absentes. Lancez install.bat une premiere fois.
  pause
  exit /b 1
)
rem Evite de reutiliser une ancienne instance du Bridge qui pourrait ne pas avoir de jeton.
powershell -NoProfile -Command "$c=Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue; if($c){exit 1}else{exit 0}"
if not errorlevel 1 goto port_ok
echo Le port 3000 est deja utilise. Fermez l'ancienne fenetre BERKIOS Bridge, puis relancez start.bat.
echo N'ouvrez pas bridge\server.mjs directement : utilisez start.bat a la racine.
pause
exit /b 1
:port_ok
rem Jeton aleatoire propre a cette session : aucun jeton a saisir dans le Studio.
for /f %%T in ('node "%~dp0bridge\gen-token.mjs"') do set "BERKIOS_SESSION_TOKEN=%%T"
if "%BERKIOS_SESSION_TOKEN%"=="" (
  echo Impossible de creer le jeton de session. Verifiez PowerShell.
  pause
  exit /b 1
)
rem Demarre le Bridge dans une fenetre distincte, avec compilation native Windows et Android active.
start "BERKIOS Bridge" /D "%~dp0bridge" cmd /k "set BERKIOS_BRIDGE_TOKEN=%BERKIOS_SESSION_TOKEN%&& set BERKIOS_ENABLE_FLUTTER_BUILD=1&& node server.mjs"
rem Attend le demarrage local du Bridge avant d'ouvrir le Studio.
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 30;$i++){ try { $r=Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000/health -TimeoutSec 1; if($r.StatusCode -eq 200){$ok=$true;break} } catch {}; Start-Sleep -Milliseconds 500 }; if(-not $ok){exit 1}"
if errorlevel 1 (
  echo Le Bridge n'a pas repondu sur le port 3000. Consultez sa fenetre.
  pause
  exit /b 1
)
cd /d "%~dp0studio"
call npm run dev -- --host 127.0.0.1 --open "http://127.0.0.1:5173/?bridgeToken=%BERKIOS_SESSION_TOKEN%"
