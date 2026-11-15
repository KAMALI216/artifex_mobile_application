#!/usr/bin/env bash
# ==============================================================================
# Artifex Local Development Orchestrator for Linux / macOS / Bash
# ==============================================================================
#
# Launches the 5 local development services:
#   1. Core API (port 8000)
#   2. ML Service (port 8001)
#   3. ML In-Process Worker
#   4. MLflow Tracking UI (port 5000)
#   5. Expo Mobile App (Metro)
#
# PHYSICAL PHONE ACCESS OVER LAN:
#   Find your PC's LAN IP with:
#     hostname -I | awk '{print $1}'    (Linux)
#     ipconfig getifaddr en0            (macOS)
#   Set in apps/mobile/.env:
#     EXPO_PUBLIC_API_BASE_URL=http://<YOUR-LAN-IP>:8000
#
# ANDROID EMULATOR ACCESS:
#   Use loopback address:
#     http://10.0.2.2:8000
# ==============================================================================

set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PYTHON_CMD="python3"
if command -v py &> /dev/null; then
    PYTHON_CMD="py -3.12"
fi

echo "=========================================================="
echo "         Starting Artifex Local Development Suite         "
echo "=========================================================="
echo "Root Directory: ${ROOT_DIR}"

cleanup() {
    echo ""
    echo "Shutting down Artifex development services..."
    kill $(jobs -p) 2>/dev/null || true
    wait
    echo "All background processes terminated."
}
trap cleanup SIGINT SIGTERM EXIT

# 1. Start Core API
echo "[1/5] Launching Core API on port 8000..."
(cd "${ROOT_DIR}/services/api" && ${PYTHON_CMD} -m uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload) &

# 2. Start ML Service
echo "[2/5] Launching ML Service on port 8001..."
(cd "${ROOT_DIR}/services/ml" && ${PYTHON_CMD} -m uvicorn src.main:app --host 0.0.0.0 --port 8001 --reload) &

# 3. Start ML Job Worker
echo "[3/5] Launching ML Background Job Worker..."
(cd "${ROOT_DIR}/services/ml" && ${PYTHON_CMD} -m src.worker) &

# 4. Start MLflow UI
echo "[4/5] Launching MLflow UI on port 5000..."
(cd "${ROOT_DIR}/services/ml" && ${PYTHON_CMD} -m mlflow ui --port 5000 --backend-store-uri ./mlruns) &

# 5. Start Expo Metro Bundler (foreground)
echo "[5/5] Launching Expo Metro Bundler..."
echo "Physical Phone Access: EXPO_PUBLIC_API_BASE_URL=http://<LAN-IP>:8000"
echo "Android Emulator Access: http://10.0.2.2:8000"
echo "=========================================================="

cd "${ROOT_DIR}/apps/mobile"
npx expo start
