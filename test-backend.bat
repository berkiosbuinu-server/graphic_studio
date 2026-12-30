@echo off
cd /d "%~dp0backend"
node --experimental-sqlite server.js
