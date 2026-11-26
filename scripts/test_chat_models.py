"""
Test completion with max_tokens: 1024 and check content.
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

for model in ["mistralai/mistral-large-4-1t-a52b", "nvidia/nemotron-3.5-lightning-30b-a3b"]:
    print(f"\n--- Model: {model} ---")
    payload = {
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": "Generate a short JSON object for a handcrafted terracotta vase: {\"title\": \"...\", \"description\": \"...\"}"
            }
        ],
        "max_tokens": 512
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
        with urllib.request.urlopen(req, timeout=30, context=ctx) as resp:
            data = json.loads(resp.read().decode())
            msg = data["choices"][0]["message"]
            print("Status:", resp.status)
            print("Content:", msg.get("content"))
            if msg.get("reasoning_content"):
                print("Reasoning length:", len(msg["reasoning_content"]))
            break
    except Exception as e:
        print("Error:", e)
