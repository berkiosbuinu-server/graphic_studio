@echo off
setlocal
cd /d "%~dp0"
call "%~dp0install-desktop-tauri.bat" %*
exit /b %errorlevel%
