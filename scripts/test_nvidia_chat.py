"""
Test chat completion with available models on NVIDIA NIM using the user's key.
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

test_models = [
    "meta/muse-glimmer-30b",
    "google/gemma-3-12b-it",
    "mistralai/mistral-large-4-1t-a52b",
    "z-ai/glm-5.3-flash",
    "nvidia/nemotron-3.5-lightning-30b-a3b"
]

for model in test_models:
    print(f"Testing model {model}...")
    payload = {
        "model": model,
        "messages": [
            {"role": "user", "content": "Write a 1-sentence description for a handmade terracotta pot."}
        ],
        "max_tokens": 60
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
        with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
            data = json.loads(resp.read().decode())
            print(f"  SUCCESS HTTP {resp.status}!")
            print(f"  Result: {data['choices'][0]['message']['content'].strip()}")
            break
    except urllib.error.HTTPError as e:
        print(f"  HTTP {e.code}: {e.read().decode()[:150]}")
    except Exception as e:
        print(f"  Error: {e}")
