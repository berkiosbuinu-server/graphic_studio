@echo off
rem Essai du Store sur ce poste : http://127.0.0.1:8080/store (cles de test, jamais en ligne).
setlocal
cd /d "%~dp0"
py -m pip install -r requirements.txt || exit /b 1
set "BKSP_REPOSITORY_API_KEY=test-editeur-local"
set "BKSP_STORE_ADMIN_KEY=test-moderateur-local"
py -m uvicorn app:app --host 127.0.0.1 --port 8080
