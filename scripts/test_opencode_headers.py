"""
Test OpenCode with proper User-Agent headers to pass Cloudflare WAF.
"""
import json
import ssl
import urllib.request
import urllib.error

ctx = ssl.create_default_context()

OPENCODE_KEYS = {
    "opencode_api_1": "oc_sk_0d66cdc29ded_XGkt6OufSu68Gx3gHUjG7fQDIJ--n5bW",
    "opencode_api_2": "oc_sk_2f5b34f67547_w0BcMDYQS9_FyIo_Co9aAEgY_4R9XPY0"
}

headers_to_try = [
    {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"},
    {"User-Agent": "curl/8.4.0", "Accept": "*/*"},
    {"User-Agent": "OpenCode/1.0.0"}
]

for label, key in OPENCODE_KEYS.items():
    print(f"\nTesting {label} with custom headers...")
    for h in headers_to_try:
        ua = h["User-Agent"]
        req_headers = {"Authorization": f"Bearer {key}", **h}
        req = urllib.request.Request("https://opencode.ai/zen/v1/models", headers=req_headers)
        try:
            with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
                data = json.loads(resp.read().decode())
                models = [m.get("id") for m in data.get("data", [])]
                print(f"  [{ua[:15]}] SUCCESS! Models count: {len(models)}")
                print(f"  Sample models: {models[:5]}")
                break
        except urllib.error.HTTPError as e:
            print(f"  [{ua[:15]}] HTTP {e.code}: {e.read().decode()[:120]}")
        except Exception as e:
            print(f"  [{ua[:15]}] Error: {e}")
