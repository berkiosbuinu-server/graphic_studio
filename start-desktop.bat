@echo off
setlocal
cd /d "%~dp0"
call "%~dp0start-desktop-tauri.bat" %*
exit /b %errorlevel%
