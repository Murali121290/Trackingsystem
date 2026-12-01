@echo off
setlocal
echo Sending simulated incoming email to CRM Webhook...

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0test_send_email.ps1" %*

pause
