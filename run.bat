@echo off
REM cricket3d playtest. English-only, CRLF.
cd /d "%~dp0"
echo Starting 3D Cricket ...
if not exist "node_modules" call npm install
call npm run dev -- --open
pause