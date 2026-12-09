@echo off
setlocal
cd /d "%~dp0"

echo ======================================================
echo                 SHIPFLOW ADMIN SERVICE
echo ======================================================

if not exist "backend\.env" (
  echo [CANH BAO] Chua co backend\.env. Dang mo trinh cau hinh lan dau...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-local.ps1"
  if errorlevel 1 (
    echo [LOI] Khong the tao backend\.env. Hay kiem tra lai thong tin.
    pause
    exit /b 1
  )
)

echo [1/3] Khoi dong Kafka trong Docker...
docker compose up -d kafka
if errorlevel 1 (
  echo [LOI] Khong khoi dong duoc Kafka. Hay mo Docker Desktop va thu lai.
  pause
  exit /b 1
)

echo [2/3] Mo Backend Go...
start "ShipFlow - Backend" cmd /k "cd /d ""%~dp0backend"" && go mod tidy && go run ./cmd/server"

echo [3/3] Mo Frontend React...
start "ShipFlow - Frontend" cmd /k "cd /d ""%~dp0frontend"" && if not exist node_modules npm install && npm run dev"

echo.
echo Backend:  http://localhost:8080/health
echo Frontend: http://localhost:5173
echo.
echo Hay dam bao PostgreSQL 16 va Docker Desktop dang chay.
echo Giu hai cua so Backend va Frontend mo trong khi su dung.
pause
endlocal
