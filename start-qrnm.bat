@echo off
title QRNM - Quantum-Readiness Network Map
cd /d "%~dp0"
echo Starting QRNM at http://127.0.0.1:3105 ...
start "" http://127.0.0.1:3105
npx next start --hostname 127.0.0.1 --port 3105
pause
