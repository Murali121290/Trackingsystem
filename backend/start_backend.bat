@echo off
echo Starting CRM Support Backend on http://localhost:8000 ...
set PYTHONPATH=%~dp0
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
pause
