@echo off
cd /d "%~dp0"
title Collega Google all'orologio
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0collega-google.ps1"
echo.
pause
