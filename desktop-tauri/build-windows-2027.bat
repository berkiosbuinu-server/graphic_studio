@echo off
setlocal EnableExtensions
cd /d "%~dp0"
echo =====================================================
echo  BERKIOS GRAPHIC STUDIO 2027 - WINDOWS RELEASE
echo  NSIS EXE + MSI
echo ==================================================
where node >nul 2>nul || (echo [ERREUR] Node.js 22.18+ est requis.& exit /b 1)
where rustc >nul 2>nul || (echo [ERREUR] Rust stable MSVC est requis.& exit /b 1)
where cargo >nul 2>nul || (echo [ERREUR] Cargo est requis.& exit /b 1)
node -e "const v=process.versions.node.split('.').map(Number);if(v[0]<22||(v[0]===22&&v[1]<18))process.exit(1)" || (echo [ERREUR] Node.js 22.18+ minimum.& exit /b 1)
if not exist node_modules (
  echo [INFO] Installation des dependances Desktop...
  call npm ci
  if errorlevel 1 exit /b 1
)
echo [1/3] Preparation complete de l'application...
call node scripts/prepare.mjs
if errorlevel 1 exit /b 1
echo [2/3] Compilation des installateurs NSIS EXE et MSI...
call npx tauri build --config src-tauri/tauri.windows.conf.json
if errorlevel 1 exit /b 1
echo [3/3] Recherche des installateurs...
echo NSIS EXE : src-tauri\target\release\bundle\nsis\
echo MSI      : src-tauri\target\release\bundle\msi\
echo.
echo Build Windows termine. Verifiez les deux dossiers ci-dessus.
exit /b 0
