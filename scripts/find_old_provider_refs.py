import os

targets = ["services/api", "services/ml"]
keywords = ["NVIDIA", "HF_", "QWEN", "_call_nvidia", "deepseek-v4"]

for target in targets:
    for root, dirs, files in os.walk(target):
        if any(ignored in root for ignored in [".pytest_cache", ".ruff_cache", ".venv", "__pycache__"]):
            continue
        for f in files:
            p = os.path.join(root, f)
            try:
                with open(p, "r", encoding="utf-8") as fp:
                    for i, line in enumerate(fp, 1):
                        if any(k in line for k in keywords):
                            print(f"{p}:{i} -> {line.strip()[:100]}")
            except Exception:
                pass
