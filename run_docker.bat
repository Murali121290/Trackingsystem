@echo off
echo =======================================================
echo Building and Running CRM in Docker on Port 7000...
echo Database: cms_db (via cms_backend_default network)
echo =======================================================

cd /d %~dp0
docker compose down
docker compose up -d --build

echo.
echo =======================================================
echo CRM is running in Docker on:
echo   Web Application: http://localhost:7000
echo   API Docs:        http://localhost:7000/docs
echo =======================================================
pause
