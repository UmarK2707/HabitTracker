@echo off
title PinkBloom - Personal Planner & Habit Studio
color 0D
cd /d "%~dp0"

echo.
echo   =====================================================
echo     Starting PinkBloom Planner ^& Habit Studio...
echo   =====================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo   [ERROR] Node.js was not found on your system!
    echo   Please install Node.js from https://nodejs.org/
    echo.
    pause
    exit /b 1
)

REM Check if server is already running on port 3456
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3456/api/health' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>nul
if %errorlevel% equ 0 (
    echo   PinkBloom is already running! Opening your browser...
    start "" "http://localhost:3456"
    timeout /t 2 >nul
    exit /b 0
)

REM Open the browser after a short delay while Node starts
start "" /b powershell -NoProfile -Command "Start-Sleep -Milliseconds 900; Start-Process 'http://localhost:3456'"

node server.js
echo.
pause
