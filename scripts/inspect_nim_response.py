"""
Inspect raw JSON response from NVIDIA NIM.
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
nvidia_key = env_vars.get("NVIDIA_API_KEY")

payload = {
    "model": "nvidia/nemotron-3.5-lightning-30b-a3b",
    "messages": [
        {"role": "user", "content": "Write a 1-sentence product description for handcrafted Gorakhpur Terracotta vase."}
    ],
    "max_tokens": 100
}

req = urllib.request.Request(
    "https://integrate.api.nvidia.com/v1/chat/completions",
    data=json.dumps(payload).encode(),
    headers={
        "Authorization": f"Bearer {nvidia_key}",
        "Content-Type": "application/json"
    },
    method="POST"
)

try:
    with urllib.request.urlopen(req, timeout=20, context=ctx) as resp:
        body = resp.read().decode()
        print("Status:", resp.status)
        parsed = json.loads(body)
        print("Keys:", parsed.keys())
        choice = parsed.get("choices", [{}])[0]
        print("Choice:", json.dumps(choice, indent=2))
except Exception as e:
    print("Error:", e)
