@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Status-USB.ps1"
if errorlevel 1 echo Diagnostyka nie zakonczyla sie poprawnie.
pause
