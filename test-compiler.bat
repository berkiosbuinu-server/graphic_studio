@echo off
setlocal
cd /d "%~dp0compiler"
echo === Tests du compilateur BERKIOS CODE ===
call npm test
if errorlevel 1 (
  echo Des tests ont echoue.
  pause
  exit /b 1
)
echo.
echo Tout est OK.
pause
