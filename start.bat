@echo off
title WeatherGPT Launcher
echo ========================================================
echo               Starting WeatherGPT Cockpit
echo ========================================================
echo.

:: Check for virtual environment in backend\venv
if not exist "backend\venv\Scripts\activate.bat" (
    echo [1/3] Creating virtual environment in backend\venv...
    python -m venv backend\venv
    call backend\venv\Scripts\activate.bat
    echo [2/3] Installing Python dependencies...
    pip install -r backend\requirements.txt
) else (
    call backend\venv\Scripts\activate.bat
)

echo.
echo [3/3] Launching FastAPI Backend and Vite Frontend...
echo.

:: Start FastAPI backend in a new window
start "WeatherGPT Backend (Port 8000)" cmd /k "cd /d "%~dp0backend" && ..\backend\venv\Scripts\activate && uvicorn main:app --reload --port 8000"

:: Start Vite dev server in a new window
start "WeatherGPT Frontend (Port 5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo Backend:  http://127.0.0.1:8000
echo Frontend: http://localhost:5173
echo.
echo Both services are starting in separate windows.
pause

