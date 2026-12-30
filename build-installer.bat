@echo off
setlocal
cd /d "%~dp0"
echo BERKIOS GRAPHIC STUDIO - installateur Tauri 2 uniquement
call "%~dp0build-desktop-tauri.bat" %*
exit /b %errorlevel%
