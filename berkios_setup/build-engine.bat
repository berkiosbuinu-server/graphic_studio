@echo off
rem Compile BERKIOS SETUP (bksp.exe et bksp-setup.exe) et les place dans berkios_setup\bin.
setlocal
cd /d "%~dp0engine"
where cargo >nul 2>nul || (echo ERREUR : Rust introuvable. Installez-le depuis https://rustup.rs & exit /b 1)
set "CARGO_TARGET_DIR=%CD%\target"
cargo test --release || exit /b 1
cargo build --release || exit /b 1
if not exist "%~dp0bin" mkdir "%~dp0bin"
copy /y "target\release\bksp.exe" "%~dp0bin\" >nul || exit /b 1
copy /y "target\release\bksp-setup.exe" "%~dp0bin\" >nul || exit /b 1
echo Termine : %~dp0bin
