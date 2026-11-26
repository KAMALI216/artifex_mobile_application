"""
Test NVIDIA_QWEN_IMAGE_EDIT_API_KEY against NVIDIA models endpoint.
"""
import os
import json
import ssl
import urllib.request

env_path = os.path.join(os.path.dirname(__file__), "..", "services", "api", ".env")
env_vars = {}
with open(env_path, "r", encoding="utf-8") as f:
    for line in f:
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env_vars[k.strip()] = v.strip()

ctx = ssl.create_default_context()
qwen_key = env_vars.get("NVIDIA_QWEN_IMAGE_EDIT_API_KEY")

print("Checking NVIDIA_QWEN_IMAGE_EDIT_API_KEY on https://integrate.api.nvidia.com/v1/models...")
req = urllib.request.Request(
    "https://integrate.api.nvidia.com/v1/models",
    headers={"Authorization": f"Bearer {qwen_key}"}
)
try:
    with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
        data = json.loads(resp.read().decode())
        models = [m.get("id") for m in data.get("data", [])]
        print(f"Key valid! Found {len(models)} models.")
        qwen_models = [m for m in models if "qwen" in m.lower()]
        print("Qwen models:", qwen_models)
        image_models = [m for m in models if "image" in m.lower() or "edit" in m.lower() or "sd" in m.lower() or "diff" in m.lower()]
        print("Image/Edit models:", image_models)
except Exception as e:
    print("Error:", e)
