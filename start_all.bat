@echo off
echo ========================================================
echo Starting Enterprise CRM (Backend & Frontend)
echo Database: cms_db (127.0.0.1:5433)
echo ========================================================

start "CRM Backend (FastAPI)" cmd /k "cd /d %~dp0backend && set PYTHONPATH=%~dp0backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"

timeout /t 3 /nobreak >nul

start "CRM Frontend (Vite React)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo CRM is launching!
echo Backend:  http://localhost:8000/docs
echo Frontend: http://localhost:3000
