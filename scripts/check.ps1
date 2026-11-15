<#
.SYNOPSIS
    Artifex Multi-Project Validation Gate Script for Windows PowerShell.

.DESCRIPTION
    Executes linting, typechecking, and unit tests across all three Artifex codebases:
    1. apps/mobile   (ESLint, TypeScript noEmit, Jest)
    2. services/api  (Ruff, Mypy, Pytest)
    3. services/ml   (Ruff, Mypy, Pytest)
    4. Secrets scan  (Verifies no keys and all .env.example values are empty)
#>

param(
    [string]$PythonCmd = "py -3.12"
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "          Artifex Full Project Validation Gate            " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Workspace Root: $RootDir" -ForegroundColor Gray

$Passed = $true

function Run-Step {
    param(
        [string]$Name,
        [string]$Directory,
        [string]$Command
    )

    Write-Host "`n>>> [RUNNING] $Name" -ForegroundColor Yellow
    Push-Location $Directory
    try {
        Invoke-Expression $Command
        if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne $null) {
            Write-Host ">>> [FAILED] $Name (Exit code: $LASTEXITCODE)" -ForegroundColor Red
            $script:Passed = $false
        } else {
            Write-Host ">>> [PASSED] $Name" -ForegroundColor Green
        }
    } catch {
        Write-Host ">>> [ERROR] $Name : $_" -ForegroundColor Red
        $script:Passed = $false
    } finally {
        Pop-Location
    }
}

# --- 1. APPS/MOBILE ---
Run-Step "Mobile: ESLint" "$RootDir\apps\mobile" "npm run lint"
Run-Step "Mobile: TypeScript Check" "$RootDir\apps\mobile" "npm run typecheck"
Run-Step "Mobile: Jest Tests" "$RootDir\apps\mobile" "npm test"

# --- 2. SERVICES/API ---
Run-Step "API: Ruff Lint" "$RootDir" "$PythonCmd -m ruff check services/api"
Run-Step "API: Mypy Typecheck" "$RootDir" "$PythonCmd -m mypy services/api/src"
Run-Step "API: Pytest Suite" "$RootDir" "$PythonCmd -m pytest services/api"

# --- 3. SERVICES/ML ---
Run-Step "ML: Ruff Lint" "$RootDir" "$PythonCmd -m ruff check services/ml"
Run-Step "ML: Mypy Typecheck" "$RootDir" "$PythonCmd -m mypy --config-file services/ml/pyproject.toml services/ml/src"
Run-Step "ML: Pytest Suite" "$RootDir" "$PythonCmd -m pytest services/ml"

# --- 4. SECRETS SCAN ---
Run-Step "Workspace: Secrets & .env.example Scan" "$RootDir" "$PythonCmd scripts/scan_secrets.py"

Write-Host "`n==========================================================" -ForegroundColor Cyan
if ($Passed) {
    Write-Host "  VALIDATION GATE PASSED: ALL CHECKS & TESTS GREEN  " -ForegroundColor Black -BackgroundColor Green
    Write-Host "==========================================================" -ForegroundColor Cyan
    exit 0
} else {
    Write-Host "  VALIDATION GATE FAILED: ONE OR MORE CHECKS FAILED " -ForegroundColor White -BackgroundColor Red
    Write-Host "==========================================================" -ForegroundColor Cyan
    exit 1
}
