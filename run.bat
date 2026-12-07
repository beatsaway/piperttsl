@echo off
setlocal
title Alba - multithreaded
cd /d "%~dp0"

echo.
echo   Alba - Piper voice, multithreaded
echo   --------------------------------
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   Node.js was not found on your PATH.
  echo   Install the LTS build from https://nodejs.org and run this file again.
  echo.
  pause
  exit /b 1
)

if not exist "vendor\118\ort-wasm-simd-threaded.wasm" (
  echo   The threaded onnxruntime build is missing: vendor\118\ort-wasm-simd-threaded.wasm
  echo   Fetch it from https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/
  echo.
  pause
  exit /b 1
)

rem Optional first argument sets the port:  run.bat 8080
if not "%~1"=="" set "PORT=%~1"

echo   Starting server. The browser opens by itself; close this window to stop.
echo.

node server.mjs --open

echo.
echo   Server stopped.
pause
