#!/usr/bin/env python3
"""
Artifex Supabase Migration Runner
File: scripts/migrate.py

Applies migrations from supabase/migrations/ in sequential order against the
PostgreSQL database specified in DATABASE_URL.
Tracks applied migrations in public._migrations table to ensure idempotent execution.

Usage:
    python scripts/migrate.py
    python scripts/migrate.py --dry-run
    python scripts/migrate.py --status
"""

import argparse
import asyncio
import os
import sys
from pathlib import Path
from typing import List, Tuple

try:
    import asyncpg
except ImportError:
    print("[!] Error: 'asyncpg' is required. Install with: pip install asyncpg")
    sys.exit(1)


def load_env() -> dict:
    """Loads environment variables from workspace .env file."""
    env = {}
    root_dir = Path(__file__).resolve().parent.parent
    env_file = root_dir / ".env"
    if env_file.exists():
        with open(env_file, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    env[k.strip()] = v.strip().strip("'\"")
    for k, v in os.environ.items():
        env[k] = v
    return env


def get_migration_files(migrations_dir: Path) -> List[Path]:
    """Returns sorted list of .sql migration files."""
    if not migrations_dir.exists():
        raise FileNotFoundError(f"Migrations directory not found: {migrations_dir}")
    files = sorted(migrations_dir.glob("*.sql"))
    return files


async def init_migration_table(conn: asyncpg.Connection) -> None:
    """Ensures migration tracking table exists."""
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS public._migrations (
            name TEXT PRIMARY KEY,
            applied_at TIMESTAMPTZ DEFAULT NOW()
        );
    """)


async def get_applied_migrations(conn: asyncpg.Connection) -> set:
    """Fetches already applied migration names."""
    rows = await conn.fetch("SELECT name FROM public._migrations;")
    return {r["name"] for r in rows}


async def run_migrations(dsn: str, migrations_dir: Path, dry_run: bool = False, status_only: bool = False) -> None:
    migration_files = get_migration_files(migrations_dir)
    print(f"\n==========================================================")
    print(f"             Artifex Supabase Migration Engine            ")
    print(f"==========================================================")
    print(f"[*] Total migration files found: {len(migration_files)}")

    print(f"[*] Connecting to Supabase PostgreSQL...")
    try:
        conn = await asyncpg.connect(dsn, timeout=15)
        print(f"[+] Connected successfully!\n")
    except Exception as e:
        print(f"[!] Database connection failed: {e}")
        sys.exit(1)

    try:
        await init_migration_table(conn)
        applied = await get_applied_migrations(conn)

        pending: List[Path] = [f for f in migration_files if f.name not in applied]

        print(f"[*] Applied migrations: {len(applied)}")
        print(f"[*] Pending migrations: {len(pending)}")

        if status_only:
            print("\n--- Migration Status ---")
            for f in migration_files:
                status = "[APPLIED]" if f.name in applied else "[PENDING]"
                print(f"  {status} {f.name}")
            return

        if not pending:
            print("\n[+] Database is already completely up to date!")
            return

        print(f"\n--- Applying {len(pending)} Migration(s) ---")
        for f in pending:
            print(f"[*] Applying: {f.name} ... ", end="", flush=True)
            if dry_run:
                print("[DRY RUN - SKIPPED]")
                continue

            sql_content = f.read_text(encoding="utf-8")
            start_time = asyncio.get_event_loop().time()
            try:
                # Execute migration
                await conn.execute(sql_content)
                # Record migration
                await conn.execute(
                    "INSERT INTO public._migrations (name) VALUES ($1);",
                    f.name
                )
                duration = asyncio.get_event_loop().time() - start_time
                print(f"[OK] ({duration:.2f}s)")
            except Exception as e:
                print(f"[FAILED]\n")
                print(f"==========================================================")
                print(f"[!] Error executing migration: {f.name}")
                print(f"    Details: {e}")
                print(f"==========================================================")
                sys.exit(1)

        print(f"\n==========================================================")
        print(f"[+] All migrations applied successfully!")
        print(f"==========================================================\n")

    finally:
        await conn.close()


def main():
    parser = argparse.ArgumentParser(description="Artifex Supabase Migration Runner")
    parser.add_argument("--dry-run", action="store_true", help="Inspect pending migrations without executing")
    parser.add_argument("--status", action="store_true", help="Print status of all migrations")
    parser.add_argument("--dsn", type=str, default=None, help="Override PostgreSQL connection string")
    args = parser.parse_args()

    env = load_env()
    dsn = args.dsn or env.get("DATABASE_URL")
    if not dsn:
        print("[!] Error: DATABASE_URL not found in .env or arguments.")
        sys.exit(1)

    root_dir = Path(__file__).resolve().parent.parent
    migrations_dir = root_dir / "supabase" / "migrations"

    asyncio.run(run_migrations(dsn, migrations_dir, dry_run=args.dry_run, status_only=args.status))


if __name__ == "__main__":
    main()

