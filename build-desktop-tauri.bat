@echo off
setlocal
cd /d "%~dp0"
rem Options (combinables) : "offline" = WebView2 inclus ; "atelier" = Studio de l'atelier ExcelPro (conversion Excel, a publier dans la console admin ExcelPro).
rem Sans "atelier" : Studio PUBLIC, sans le convertisseur Excel.
set "ATELIER="
set "OFFLINE="
for %%A in (%*) do (
  if /i "%%A"=="atelier" set "ATELIER=1"
  if /i "%%A"=="offline" set "OFFLINE=1"
)
if defined ATELIER (set "VITE_ATELIER=1" & echo Mode ATELIER : le convertisseur Excel est inclus ^(reserve aux comptes administrateurs ExcelPro^).) else (set "VITE_ATELIER=" & echo Mode PUBLIC : sans convertisseur Excel.)
rem Fabrique l'installateur Windows (NSIS) de BERKIOS GRAPHIC STUDIO 2027 : Studio, Bridge, bibliotheques, Node et hote natif embarques.
rem Option : build-desktop-tauri.bat offline  -> embarque aussi WebView2 (installateur plus gros, aucune connexion requise chez l'utilisateur).
where node >nul 2>nul || (echo Node.js est introuvable. Installez Node.js 22.18+ : https://nodejs.org & pause & exit /b 1)
node -e "const v=process.versions.node.split('.').map(Number);if(v[0]<22||(v[0]===22&&v[1]<18))process.exit(1)" || (echo Node.js 22.18+ est requis pour la livraison 2027. & pause & exit /b 1)
where rustc >nul 2>nul || (echo Rust est introuvable. Installez-le : https://rustup.rs ^(puis rouvrez ce terminal^) & pause & exit /b 1)
if not exist studio\node_modules (pushd studio & call npm install || (echo Echec npm install du Studio. & popd & pause & exit /b 1) & popd)
pushd studio & call npm run build || (echo Echec de la compilation du Studio. & popd & pause & exit /b 1) & popd
pushd desktop-tauri
if not exist node_modules call npm install || (echo Echec npm install de Tauri. & popd & pause & exit /b 1)
if defined OFFLINE (call npm run build:offline) else (call npm run build)
if errorlevel 1 (echo Echec de la creation de l'installateur. & popd & pause & exit /b 1)
popd
echo.
echo Installateur : desktop-tauri\src-tauri\target\release\bundle\nsis
if defined ATELIER echo Atelier : publiez-le avec  node scripts\publish-studio-release.mjs --email VOTRE_EMAIL_ADMIN
pause
