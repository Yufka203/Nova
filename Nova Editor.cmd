@echo off
setlocal
cd /d "%~dp0"
if not exist "build\Release\nova_editor_host.exe" goto setup
if not exist "build\Release\nova.exe" goto setup
if not exist "Editor\node_modules\electron\dist\electron.exe" goto setup
if not exist "Editor\node_modules\cannon-es\dist\cannon-es.cjs.js" goto setup
if not exist "Editor\dist\code.js" goto setup
goto launch

:setup
powershell.exe -NoProfile -File "%~dp0Editor\Setup.ps1"
if errorlevel 1 (
  echo Setup failed. See Editor/README.md for manual build steps.
  pause
  exit /b 1
)
:launch
start "Nova Engine" "%~dp0Editor\node_modules\electron\dist\electron.exe" "%~dp0Editor"
