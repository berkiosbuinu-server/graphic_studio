@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js est introuvable. Installez Node.js 22 LTS : https://nodejs.org & pause & exit /b 1)
where rustc >nul 2>nul || (echo Rust est introuvable. Installez-le : https://rustup.rs  ^(puis rouvrez ce terminal^) & pause & exit /b 1)
pushd studio && call npm install && call npm run build || (echo Echec du Studio. & popd & pause & exit /b 1)
popd
pushd desktop-tauri && call npm install || (echo Echec de l'installation de Tauri. & popd & pause & exit /b 1)
popd
echo.
echo Termine. Lancez start-desktop-tauri.bat
pause
