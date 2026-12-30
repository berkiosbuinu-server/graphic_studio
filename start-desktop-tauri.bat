@echo off
setlocal
cd /d "%~dp0desktop-tauri"
if not exist node_modules (echo Lancez d'abord install-desktop-tauri.bat & pause & exit /b 1)
call npm start
