#!/usr/bin/env python3
"""
Artifex Unified Local Development Orchestrator (Cross-Platform)
File: scripts/dev.py

Launches all native Artifex services concurrently:
1. Core API Service (FastAPI on http://0.0.0.0:8000)
2. ML Pipeline Service (FastAPI on http://0.0.0.0:8001)
3. ML Background Job Worker (Postgres SKIP LOCKED queue)
4. Expo Mobile Bundler (Metro on http://0.0.0.0:8081)

Features:
- Auto-detects host LAN IPv4 address for physical phone testing over Wi-Fi
- Explains Android Emulator loopback alias (http://10.0.2.2:8000)
- Handles graceful shutdown of all child processes on Ctrl+C
"""

import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional

# Color formatting
CYAN = "\033[96m"
GREEN = "\033[92m"
YELLOW = "\033[93m"
RED = "\033[91m"
BOLD = "\033[1m"
RESET = "\033[0m"


def get_lan_ip() -> str:
    """Finds primary local IPv4 address connected to the local network."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        # Does not actually send packets
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        try:
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            return "127.0.0.1"


def print_banner(lan_ip: str) -> None:
    print(f"\n{CYAN}{BOLD}=========================================================={RESET}")
    print(f"{CYAN}{BOLD}        Artifex Native Local Development Suite            {RESET}")
    print(f"{CYAN}{BOLD}=========================================================={RESET}")
    print(f"{BOLD}Host Machine LAN IPv4:{RESET} {GREEN}{lan_ip}{RESET}")
    print(f"")
    print(f"{YELLOW}{BOLD}CONNECTIVITY GUIDE:{RESET}")
    print(f"  * {BOLD}Localhost / Web:{RESET}       http://localhost:8000")
    print(f"  * {BOLD}Android Emulator:{RESET}      http://10.0.2.2:8000")
    print(f"  * {BOLD}Physical Phone (Wi-Fi):{RESET} http://{lan_ip}:8000")
    print(f"")
    print(f"To connect a physical phone running Expo Go over local Wi-Fi:")
    print(f"  1. Ensure your phone is connected to the SAME Wi-Fi network.")
    print(f"  2. In {BOLD}apps/mobile/.env{RESET}, set:")
    print(f"     {GREEN}EXPO_PUBLIC_API_BASE_URL=http://{lan_ip}:8000/api/v1{RESET}")
    print(f"  3. Scan the QR code printed by Expo Metro below.")
    print(f"{CYAN}----------------------------------------------------------{RESET}\n")


def main() -> None:
    root_dir = Path(__file__).resolve().parent.parent
    lan_ip = get_lan_ip()
    print_banner(lan_ip)

    python_executable = sys.executable

    # Define sub-services
    services = [
        {
            "name": "Core API (:8000)",
            "cwd": str(root_dir / "services" / "api"),
            "cmd": [
                python_executable,
                "-m",
                "uvicorn",
                "src.main:app",
                "--host",
                "0.0.0.0",
                "--port",
                "8000",
                "--reload",
            ],
            "env_extra": {"API_HOST": "0.0.0.0", "API_PORT": "8000"},
        },
        {
            "name": "ML Service (:8001)",
            "cwd": str(root_dir / "services" / "ml"),
            "cmd": [
                python_executable,
                "-m",
                "uvicorn",
                "src.main:app",
                "--host",
                "0.0.0.0",
                "--port",
                "8001",
                "--reload",
            ],
            "env_extra": {"ML_HOST": "0.0.0.0", "ML_PORT": "8001"},
        },
        {
            "name": "ML Worker",
            "cwd": str(root_dir / "services" / "ml"),
            "cmd": [
                python_executable,
                "-m",
                "src.worker",
            ],
            "env_extra": {},
        },
        {
            "name": "Mobile Metro (:8081)",
            "cwd": str(root_dir / "apps" / "mobile"),
            "cmd": ["npx", "expo", "start"],
            "env_extra": {
                "EXPO_PUBLIC_API_BASE_URL": f"http://{lan_ip}:8000/api/v1"
            },
        },
    ]

    running_procs: List[subprocess.Popen] = []

    def shutdown(signum=None, frame=None):
        print(f"\n{YELLOW}Shutting down Artifex development services...{RESET}")
        for p in running_procs:
            try:
                p.terminate()
            except Exception:
                pass
        time.sleep(1)
        for p in running_procs:
            try:
                p.kill()
            except Exception:
                pass
        print(f"{GREEN}All services stopped cleanly.{RESET}")
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    for svc in services:
        print(f"{GREEN}[LAUNCHING]{RESET} {svc['name']}...")
        env = os.environ.copy()
        env.update(svc["env_extra"])
        try:
            # On Windows shell=True is useful for finding npx.cmd
            use_shell = sys.platform == "win32" and svc["cmd"][0] == "npx"
            p = subprocess.Popen(
                svc["cmd"],
                cwd=svc["cwd"],
                env=env,
                shell=use_shell,
            )
            running_procs.append(p)
        except Exception as exc:
            print(f"{RED}[ERROR] Failed to start {svc['name']}: {exc}{RESET}")

    print(f"\n{GREEN}{BOLD}All Artifex services are booting in background.{RESET}")
    print(f"{CYAN}Press Ctrl+C to terminate all services.{RESET}\n")

    try:
        while True:
            time.sleep(1)
            for p in running_procs:
                if p.poll() is not None:
                    # One process terminated
                    pass
    except KeyboardInterrupt:
        shutdown()


if __name__ == "__main__":
    main()

