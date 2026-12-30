@echo off
setlocal EnableExtensions
cd /d "%~dp0"
if not defined BERKIOS_ISCC_PATH if exist "C:\Program Files\Inno Setup 7\ISCC.exe" set "BERKIOS_ISCC_PATH=C:\Program Files\Inno Setup 7\ISCC.exe"
if not defined BERKIOS_ISCC_PATH if exist "C:\Program Files (x86)\Inno Setup 7\ISCC.exe" set "BERKIOS_ISCC_PATH=C:\Program Files (x86)\Inno Setup 7\ISCC.exe"
if not defined BERKIOS_ISCC_PATH if exist "C:\Program Files\Inno Setup 6\ISCC.exe" set "BERKIOS_ISCC_PATH=C:\Program Files\Inno Setup 6\ISCC.exe"
if not exist "%CD%\build\windows\x64\runner\Release\gestion_des_clients_validation.exe" (
  echo Application compilee introuvable : lancement du build Flutter...
  where flutter >nul 2>nul || (echo ERREUR : Flutter introuvable dans PATH. & exit /b 1)
  call flutter pub get || exit /b 1
  call flutter build windows --release || exit /b 1
)
if not exist "%~dp0\build-installer.mjs" (echo ERREUR : build-installer.mjs absent. Regenerez le projet depuis BERKIOS GRAPHIC mis a jour. & exit /b 1)
echo Creation de l'installateur Inno Setup...
node "%~dp0\build-installer.mjs" --project "%CD%" --name "Gestion des clients — validation" --version "1.0.0" --id "gestion_des_clients_validation"
if errorlevel 1 (echo ERREUR : la creation du Setup.exe a echoue. & exit /b 1)
echo Termine. Verifiez le dossier build\installer.
