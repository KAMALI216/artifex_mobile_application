#!/usr/bin/env bash
# ==============================================================================
# Artifex Multi-Project Validation Gate Script for Bash / Linux / macOS
# ==============================================================================

set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PYTHON_CMD="python3"
if command -v py &> /dev/null; then
    PYTHON_CMD="py -3.12"
fi

echo "=========================================================="
echo "          Artifex Full Project Validation Gate            "
echo "=========================================================="
echo "Workspace Root: ${ROOT_DIR}"

run_step() {
    local name="$1"
    local dir="$2"
    shift 2
    echo ""
    echo ">>> [RUNNING] ${name}"
    (cd "${dir}" && "$@")
    echo ">>> [PASSED] ${name}"
}

# --- 1. APPS/MOBILE ---
run_step "Mobile: ESLint" "${ROOT_DIR}/apps/mobile" npm run lint
run_step "Mobile: TypeScript Check" "${ROOT_DIR}/apps/mobile" npm run typecheck
run_step "Mobile: Jest Tests" "${ROOT_DIR}/apps/mobile" npm test

# --- 2. SERVICES/API ---
run_step "API: Ruff Lint" "${ROOT_DIR}" ${PYTHON_CMD} -m ruff check services/api
run_step "API: Mypy Typecheck" "${ROOT_DIR}" ${PYTHON_CMD} -m mypy services/api/src
run_step "API: Pytest Suite" "${ROOT_DIR}" ${PYTHON_CMD} -m pytest services/api

# --- 3. SERVICES/ML ---
run_step "ML: Ruff Lint" "${ROOT_DIR}" ${PYTHON_CMD} -m ruff check services/ml
run_step "ML: Mypy Typecheck" "${ROOT_DIR}" ${PYTHON_CMD} -m mypy --config-file services/ml/pyproject.toml services/ml/src
run_step "ML: Pytest Suite" "${ROOT_DIR}" ${PYTHON_CMD} -m pytest services/ml

# --- 4. SECRETS SCAN ---
run_step "Workspace: Secrets & .env.example Scan" "${ROOT_DIR}" ${PYTHON_CMD} scripts/scan_secrets.py

echo ""
echo "=========================================================="
echo "  VALIDATION GATE PASSED: ALL CHECKS & TESTS GREEN        "
echo "=========================================================="
