@echo off
setlocal EnableExtensions
cd /d "%~dp0"
where flutter >nul 2>nul || (echo ERREUR : Flutter introuvable dans PATH. & exit /b 1)
echo [1/3] Recuperation des dependances...
call flutter pub get || exit /b 1
if exist "assetsapp_icon.png" (
  echo [2/3] Generation des icones Android...
  call dart run flutter_launcher_icons || exit /b 1
) else echo [2/3] Aucune icone PNG personnalisee : icone Flutter par defaut.
if /I "%~1"=="aab" (
  echo [3/3] Compilation Android App Bundle (AAB)...
  call flutter build appbundle --release || exit /b 1
  echo SUCCES : buildappoutputsundleeleaseapp-release.aab
) else (
  echo [3/3] Compilation Android APK...
  call flutter build apk --release || exit /b 1
  echo SUCCES : buildappoutputslutter-apkapp-release.apk
)
