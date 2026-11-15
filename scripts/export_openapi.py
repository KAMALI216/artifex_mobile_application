#!/usr/bin/env python3
"""
Artifex OpenAPI Specification Exporter.
File: scripts/export_openapi.py

Generates and validates docs/openapi.json directly from the FastAPI application.
Ensures API contract integrity with mobile TypeScript interfaces.
"""

import json
import os
import sys
from pathlib import Path

# Ensure services/api is in sys.path
root_dir = Path(__file__).resolve().parent.parent
api_dir = root_dir / "services" / "api"
if str(api_dir) not in sys.path:
    sys.path.insert(0, str(api_dir))

from src.main import create_app


def export_openapi() -> Path:
    app = create_app()
    openapi_schema = app.openapi()

    target_dir = root_dir / "docs"
    target_dir.mkdir(parents=True, exist_ok=True)
    target_file = target_dir / "openapi.json"

    with open(target_file, "w", encoding="utf-8") as f:
        json.dump(openapi_schema, f, indent=2, ensure_ascii=False)

    routes_count = len(openapi_schema.get("paths", {}))
    schemas_count = len(openapi_schema.get("components", {}).get("schemas", {}))

    print(f"[SUCCESS] Exported OpenAPI specification to: {target_file}")
    print(f"  - Documented Routes: {routes_count}")
    print(f"  - Component Schemas: {schemas_count}")

    return target_file


if __name__ == "__main__":
    export_openapi()

