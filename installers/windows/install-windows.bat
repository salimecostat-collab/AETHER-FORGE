@echo off
setlocal
title AETHER FORGE — Windows Desktop Installer (32-bit / 64-bit)

set "ARCH=x64"
if "%PROCESSOR_ARCHITECTURE%"=="x86" (
  if not defined PROCESSOR_ARCHITEW6432 (
    set "ARCH=x86"
  )
)

echo Launching AETHER FORGE Desktop Installer (%ARCH%)...
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-aether-forge.ps1" -Arch %ARCH% %*
if %ERRORLEVEL% NEQ 0 (
  echo.
  echo Installation exited with error code %ERRORLEVEL%.
  pause
  exit /b %ERRORLEVEL%
)
echo.
echo Installation completed successfully!
pause
