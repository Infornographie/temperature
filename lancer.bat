@echo off
cd /d "%~dp0"

if not exist "config.json" (
    echo config.json introuvable, creation a partir de config.example.json...
    copy /Y "config.example.json" "config.json" >nul
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
pause
