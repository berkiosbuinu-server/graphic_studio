@echo off
setlocal
cd /d "%~dp0"
call "%~dp0build-desktop-tauri.bat" %*
exit /b %errorlevel%
