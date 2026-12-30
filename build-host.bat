@echo off
setlocal
cd /d "%~dp0host"
where cargo >nul 2>nul || (echo Rust est introuvable. Installez-le : https://rustup.rs & pause & exit /b 1)
cargo test -p berkios-pack || (echo Tests du noyau en echec. & pause & exit /b 1)
cargo build --release -p berkios-host || (echo Compilation de l'hote en echec : envoyez la sortie ci-dessus. & pause & exit /b 1)
if not exist "%~dp0bridge\engines\native\bin" mkdir "%~dp0bridge\engines\native\bin"
copy /Y "%~dp0host\target\release\berkios-host.exe" "%~dp0bridge\engines\native\bin\berkios-host.exe" >nul
echo.
echo Hote natif : %~dp0host\target\release\berkios-host.exe
pause
