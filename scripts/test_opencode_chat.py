"""
List OpenCode models and test chat completion with a reliable model.
"""
import json
import ssl
import urllib.request
import urllib.error

ctx = ssl.create_default_context()
OPENCODE_KEY = "oc_sk_0d66cdc29ded_XGkt6OufSu68Gx3gHUjG7fQDIJ--n5bW"

req = urllib.request.Request(
    "https://opencode.ai/zen/v1/models",
    headers={
        "Authorization": f"Bearer {OPENCODE_KEY}",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
)

with urllib.request.urlopen(req, timeout=12, context=ctx) as resp:
    models = json.loads(resp.read().decode()).get("data", [])
    model_ids = [m.get("id") for m in models]
    print(f"Total models: {len(model_ids)}")
    print("Models:", model_ids[:25])

# Test chat completions with several candidate models
candidate_test_models = [
    "big-pickle",
    "mimo-v2.6-flash-free",
    "deepseek-v4.1-flash-free",
    "opencode/gpt-5.5",
    "claude-haiku-5-5"
]

for m in candidate_test_models:
    if m in model_ids:
        print(f"\nTesting OpenCode chat with model {m}...")
        payload = {
            "model": m,
            "messages": [
                {"role": "user", "content": "Write one sentence about Indian brass craft."}
            ],
            "max_tokens": 50
        }
        chat_req = urllib.request.Request(
            "https://opencode.ai/zen/v1/chat/completions",
            data=json.dumps(payload).encode(),
            headers={
                "Authorization": f"Bearer {OPENCODE_KEY}",
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            },
            method="POST"
        )
        try:
            with urllib.request.urlopen(chat_req, timeout=15, context=ctx) as chat_resp:
                res = json.loads(chat_resp.read().decode())
                print(f"  SUCCESS with {m}!")
                print("  Content:", res["choices"][0]["message"]["content"].strip())
                break
        except urllib.error.HTTPError as e:
            print(f"  HTTP {e.code}: {e.read().decode()[:150]}")
        except Exception as e:
            print(f"  Error: {e}")
