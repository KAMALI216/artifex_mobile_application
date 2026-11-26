"""
Inspect available NVIDIA models and test Hugging Face router endpoints.
"""

import os
import json
import ssl
import urllib.request
import urllib.error

env_path = os.path.join(os.path.dirname(__file__), "..", "services", "api", ".env")
env_vars = {}
with open(env_path, "r", encoding="utf-8") as f:
    for line in f:
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env_vars[k.strip()] = v.strip()

ctx = ssl.create_default_context()
nvidia_key = env_vars.get("NVIDIA_API_KEY")

print("--- NVIDIA AVAILABLE MODELS ---")
req = urllib.request.Request(
    "https://integrate.api.nvidia.com/v1/models",
    headers={"Authorization": f"Bearer {nvidia_key}"}
)
try:
    with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
        data = json.loads(resp.read().decode())
        models = [m.get("id") for m in data.get("data", [])]
        for m in sorted(models):
            print(" ", m)
except Exception as e:
    print("Error getting models:", e)

print("\n--- HUGGING FACE ROUTER ENDPOINTS ---")
hf_token = env_vars.get("HF_TOKEN")
# Test both api-inference.huggingface.co and router.huggingface.co
for host in [
    "https://router.huggingface.co/hf-inference/models/openai/whisper-large-v3",
    "https://api-inference.huggingface.co/models/openai/whisper-large-v3"
]:
    print(f"Testing {host}...")
    try:
        req = urllib.request.Request(
            host,
            data=b"dummy",
            headers={"Authorization": f"Bearer {hf_token}"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
            print(f"  Status: {resp.status}")
    except urllib.error.HTTPError as e:
        print(f"  HTTP {e.code}: {e.read().decode()[:150]}")
    except Exception as e:
        print(f"  Error: {e}")
