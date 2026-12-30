@echo off
setlocal EnableExtensions
cd /d "%~dp0"
echo [1/4] Verification des outils...
where flutter >nul 2>nul || (echo ERREUR : Flutter introuvable dans PATH. & exit /b 1)
where node >nul 2>nul || (echo ERREUR : Node.js introuvable dans PATH. & exit /b 1)
if not defined BERKIOS_ISCC_PATH if exist "C:\Program Files\Inno Setup 7\ISCC.exe" set "BERKIOS_ISCC_PATH=C:\Program Files\Inno Setup 7\ISCC.exe"
if not defined BERKIOS_ISCC_PATH if exist "C:\Program Files (x86)\Inno Setup 7\ISCC.exe" set "BERKIOS_ISCC_PATH=C:\Program Files (x86)\Inno Setup 7\ISCC.exe"
if not defined BERKIOS_ISCC_PATH if exist "C:\Program Files\Inno Setup 6\ISCC.exe" set "BERKIOS_ISCC_PATH=C:\Program Files\Inno Setup 6\ISCC.exe"
echo [2/4] Recuperation des dependances Flutter...
call flutter pub get
if errorlevel 1 exit /b 1
echo [3/4] Compilation Windows Release...
call flutter build windows --release
if errorlevel 1 exit /b 1
if not exist "%CD%\build\windows\x64\runner\Release\gestion_des_clients_validation.exe" (echo ERREUR : executable Flutter absent. & exit /b 1)
if not exist "%~dp0\build-installer.mjs" (echo ERREUR : build-installer.mjs absent. Regenerez le projet avec une version corrigee de BERKIOS GRAPHIC. & exit /b 1)
echo [4/4] Creation de l'installateur Inno Setup...
node "%~dp0\build-installer.mjs" --project "%CD%" --name "Gestion des clients — validation" --version "1.0.0" --id "gestion_des_clients_validation"
if errorlevel 1 (echo ERREUR : la compilation de l'installateur a echoue. & exit /b 1)
echo Termine. Le dossier build\installer contient le Setup.exe.
