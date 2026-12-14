@echo off
title BandoLink Server (bandokink.net)
cd /d "%~dp0"

if not exist ".env" (
  if exist ".env.example" (
    copy ".env.example" ".env" >nul
  )
)

if not exist "node_modules\vite" (
  echo Inasakinisha vifurushi (npm install)...
  call npm install --legacy-peer-deps
  if errorlevel 1 (
    echo Imeshindwa kusakinisha vifurushi. Angalia ujumbe hapo juu.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Inajenga mfumo wa uzalishaji (npm run build)...
  call npm run build
  if errorlevel 1 (
    echo Imeshindwa kujenga mfumo. Angalia ujumbe hapo juu.
    pause
    exit /b 1
  )
)

set NODE_ENV=production
echo Inawasha seva ya BandoLink kwenye http://localhost:3000 (Public: https://bandokink.net)...
call npx tsx server.ts
pause
