@echo off
setlocal EnableExtensions
cd /d "%~dp0"
if not exist "%CD%\build\windows\x64\runner\Release\gestion_des_clients_validation.exe" (
  echo Application compilee introuvable : lancement du build Flutter...
  where flutter >nul 2>nul || (echo ERREUR : Flutter introuvable dans PATH. & exit /b 1)
  call flutter pub get || exit /b 1
  call flutter build windows --release || exit /b 1
)
if not exist "%~dp0\build-installer.mjs" (echo ERREUR : build-installer.mjs absent. Regenerez le projet depuis BERKIOS GRAPHIC mis a jour. & exit /b 1)
echo Creation de l'installateur BERKIOS SETUP...
node "%~dp0\build-installer.mjs" --project "%CD%" --name "Gestion des clients — validation" --version "1.0.0" --id "gestion_des_clients_validation"
if errorlevel 1 (echo ERREUR : la creation du Setup.exe a echoue. & exit /b 1)
echo Termine. Verifiez le dossier build\installer.
