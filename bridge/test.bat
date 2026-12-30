@echo off
setlocal
where node >nul 2>nul || (echo Node.js est requis. & exit /b 1)
node --test tests\*.test.mjs
