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
node "%~dp0apply-addin-relay.mjs"
if errorlevel 1 (
  pause
  exit /b 1
)
if not exist "%USERPROFILE%\.office-addin-dev-certs\localhost.crt" (
  echo Certificat HTTPS absent : lancez d'abord install-addin-certs.bat
  pause
  exit /b 1
)
powershell -NoProfile -Command "$c=Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue; if($c){exit 1}else{exit 0}"
if errorlevel 1 (
  echo Le port 3000 est deja utilise. Fermez l'ancienne fenetre BERKIOS Bridge, puis relancez.
  pause
  exit /b 1
)
for /f %%T in ('node "%~dp0bridge\gen-token.mjs"') do set "BERKIOS_SESSION_TOKEN=%%T"
if "%BERKIOS_SESSION_TOKEN%"=="" (
  echo Impossible de creer le jeton de session.
  pause
  exit /b 1
)
start "BERKIOS Bridge" /D "%~dp0bridge" cmd /k "set BERKIOS_BRIDGE_TOKEN=%BERKIOS_SESSION_TOKEN%&& set BERKIOS_ENABLE_FLUTTER_BUILD=1&& node server.mjs"
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 30;$i++){ try { $r=Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000/health -TimeoutSec 1; if($r.StatusCode -eq 200){$ok=$true;break} } catch {}; Start-Sleep -Milliseconds 500 }; if(-not $ok){exit 1}"
if errorlevel 1 (
  echo Le Bridge n'a pas repondu sur le port 3000. Consultez sa fenetre.
  pause
  exit /b 1
)
echo %BERKIOS_SESSION_TOKEN%| clip
echo.
echo Appairage automatique : ouvrez le volet BERKIOS dans Excel, un code s'affiche,
echo puis confirmez-le dans la fenetre du Studio (une seule fois).
echo Secours : jeton de session copie dans le presse-papiers :
echo %BERKIOS_SESSION_TOKEN%
echo.
cd /d "%~dp0studio"
call npm run dev -- --host 127.0.0.1 --open "http://127.0.0.1:5173/?bridgeToken=%BERKIOS_SESSION_TOKEN%"
