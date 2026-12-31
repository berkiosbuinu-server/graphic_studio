@echo off
rem Glissez le fichier .berkios.json du projet sur ce script.
chcp 65001 >nul
if "%~1"=="" (echo Glissez le fichier .berkios.json du projet sur ce script. & pause & exit /b 1)
node "%~dp0bridge\python-installer.mjs" %*
pause
