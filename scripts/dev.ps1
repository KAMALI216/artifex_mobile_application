<#
.SYNOPSIS
    Artifex Local Development Orchestrator for Windows PowerShell.

.DESCRIPTION
    Launches the 5 required services in separate terminal windows:
    1. Core API Service (FastAPI on http://localhost:8000)
    2. ML Pipeline Service (FastAPI on http://localhost:8001)
    3. ML In-Process Job Queue Worker (Postgres SKIP LOCKED queue)
    4. MLflow Tracking UI (http://localhost:5000)
    5. Expo Mobile Development Server (React Native / Metro)

.NETWORK REACHABILITY & PHYSICAL PHONE ACCESS:
    - PHYSICAL PHONE OVER WI-FI:
      To connect a physical Android/iOS phone over local Wi-Fi, the phone must be on the same
      subnet as your PC.
      1. Run 'ipconfig' in PowerShell and look for 'IPv4 Address' under your Wi-Fi adapter (e.g. 192.168.1.45).
      2. Set in apps/mobile/.env:
         EXPO_PUBLIC_API_BASE_URL=http://<YOUR-LAN-IP>:8000
         (e.g., EXPO_PUBLIC_API_BASE_URL=http://192.168.1.45:8000)
      3. Scan the QR code displayed in the Expo Metro terminal using Expo Go.

    - ANDROID EMULATOR ACCESS:
      The standard Android emulator runs inside a virtual network and cannot reach 'localhost' directly.
      Instead, use the Android loopback alias:
      EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8000
      This is built-in as an automatic fallback in 'apps/mobile/src/config/env.ts'.
#>

param(
    [string]$PythonCmd = "py -3.12"
)

$RootDir = Split-Path -Parent $PSScriptRoot
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "         Starting Artifex Local Development Suite         " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Root Directory: $RootDir" -ForegroundColor Gray

# 1. Start Core API (Port 8000)
Write-Host "[1/5] Launching Core API on port 8000..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$RootDir\services\api'; Write-Host '--- Artifex Core API (:8000) ---' -ForegroundColor Green; $PythonCmd -m uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload"

# 2. Start ML Service (Port 8001)
Write-Host "[2/5] Launching ML Service on port 8001..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$RootDir\services\ml'; Write-Host '--- Artifex ML Service (:8001) ---' -ForegroundColor Green; $PythonCmd -m uvicorn src.main:app --host 0.0.0.0 --port 8001 --reload"

# 3. Start ML Job Queue Worker
Write-Host "[3/5] Launching ML Background Job Worker..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$RootDir\services\ml'; Write-Host '--- Artifex ML Worker ---' -ForegroundColor Green; $PythonCmd -m src.worker"

# 4. Start MLflow UI (Port 5000)
Write-Host "[4/5] Launching MLflow UI on port 5000..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$RootDir\services\ml'; Write-Host '--- MLflow UI (:5000) ---' -ForegroundColor Green; $PythonCmd -m mlflow ui --port 5000 --backend-store-uri ./mlruns"

# 5. Start Expo Mobile Dev Server
Write-Host "[5/5] Launching Expo Metro Bundler..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$RootDir\apps\mobile'; Write-Host '--- Expo Mobile App ---' -ForegroundColor Green; npx expo start"

Write-Host "----------------------------------------------------------" -ForegroundColor DarkGray
Write-Host "All 5 processes launched in separate windows." -ForegroundColor Green
Write-Host "Physical Phone Access: EXPO_PUBLIC_API_BASE_URL=http://<LAN-IP>:8000" -ForegroundColor Cyan
Write-Host "Android Emulator Access: http://10.0.2.2:8000" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
