@echo off
rem A lancer UNE fois : cree et approuve le certificat HTTPS localhost pour Office.
cd /d "%~dp0studio"
call npx --yes office-addin-dev-certs install
echo.
echo Si Windows demande d'approuver le certificat, acceptez. Puis lancez start-addin.bat
pause
