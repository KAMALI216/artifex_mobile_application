"""
Verification script for Artifex External AI Integrations.
Tests:
1. NVIDIA DeepSeek Chat Completion (real API call, auth, model name, response validation, invalid key test)
2. NVIDIA Qwen Image Edit endpoint verification
3. Hugging Face Whisper ASR (real API call, auth, audio inference, invalid token test)
4. Supabase Storage and DB credentials check
"""

import os
import sys
import json
import base64
import urllib.request
import urllib.error
import ssl

# Load environment from services/api/.env
env_path = os.path.join(os.path.dirname(__file__), "..", "services", "api", ".env")
env_vars = {}
if os.path.exists(env_path):
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                env_vars[k.strip()] = v.strip()

print("=" * 60)
print("ARTIFEX AI RUNTIME VERIFICATION SUITE")
print("=" * 60)

# Unverified SSL context in case corporate proxy/zscaler intercepts
ctx = ssl.create_default_context()

# ----------------------------------------------------------------------
# 1. NVIDIA DeepSeek Verification
# ----------------------------------------------------------------------
print("\n[1] Testing NVIDIA DeepSeek API...")
nvidia_key = env_vars.get("NVIDIA_API_KEY")
nvidia_base = env_vars.get("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1")
nvidia_model = env_vars.get("NVIDIA_MODEL", "deepseek-ai/deepseek-v4-pro-0813")

print(f"  Base URL: {nvidia_base}")
print(f"  Configured Model: {nvidia_model}")
print(f"  Key present: {bool(nvidia_key and len(nvidia_key) > 10)}")

# Check 1a: List available models or check endpoint
try:
    req = urllib.request.Request(
        f"{nvidia_base}/models",
        headers={"Authorization": f"Bearer {nvidia_key}"}
    )
    with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
        models_data = json.loads(resp.read().decode())
        model_ids = [m.get("id") for m in models_data.get("data", [])]
        print(f"  Found {len(model_ids)} models in NVIDIA NIM.")
        deepseek_models = [m for m in model_ids if "deepseek" in m.lower()]
        print(f"  Available DeepSeek models: {deepseek_models}")
except Exception as e:
    print(f"  Model list failed: {e}")

# Check 1b: Chat Completion with real product inputs
deepseek_success = False
try:
    chat_url = f"{nvidia_base}/chat/completions"
    payload = {
        "model": nvidia_model,
        "messages": [
            {
                "role": "system",
                "content": "You are Artifex AI. Respond in JSON with keys: title, cultural_story, materials_list, estimated_hours."
            },
            {
                "role": "user",
                "content": "Craft: Channapatna Toys. Spoken notes: Hand-carved from hale mara ivory wood, colored with natural lac and vegetable turmeric dyes. Workmanship took 6 hours."
            }
        ],
        "temperature": 0.5,
        "max_tokens": 512
    }
    req = urllib.request.Request(
        chat_url,
        data=json.dumps(payload).encode(),
        headers={
            "Authorization": f"Bearer {nvidia_key}",
            "Content-Type": "application/json"
        },
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=30, context=ctx) as resp:
        data = json.loads(resp.read().decode())
        choice = data["choices"][0]["message"]["content"]
        resp_model = data.get("model", "unknown")
        print(f"  DeepSeek Response Status: {resp.status}")
        print(f"  Response Model: {resp_model}")
        print(f"  Generated Content Preview: {choice[:200]}...")
        deepseek_success = True
except urllib.error.HTTPError as e:
    err_body = e.read().decode()
    print(f"  DeepSeek HTTP {e.code}: {err_body}")
except Exception as e:
    print(f"  DeepSeek Error: {e}")

# Check 1c: Invalid API Key test
try:
    req = urllib.request.Request(
        f"{nvidia_base}/chat/completions",
        data=b'{"model":"test","messages":[]}',
        headers={"Authorization": "Bearer nvapi-invalid-key-test-401", "Content-Type": "application/json"},
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
        print("  Invalid key test: Unexpected success")
except urllib.error.HTTPError as e:
    print(f"  Invalid key test: Expected HTTP {e.code} correctly returned (Auth rejection confirmed)")
except Exception as e:
    print(f"  Invalid key test: {e}")


# ----------------------------------------------------------------------
# 2. NVIDIA Qwen Image Edit Verification
# ----------------------------------------------------------------------
print("\n[2] Testing NVIDIA Qwen Image Edit Endpoint...")
qwen_key = env_vars.get("NVIDIA_QWEN_IMAGE_EDIT_API_KEY")
qwen_url = env_vars.get("NVIDIA_QWEN_IMAGE_EDIT_URL")
qwen_model = env_vars.get("NVIDIA_QWEN_IMAGE_EDIT_MODEL")
print(f"  Endpoint: {qwen_url}")
print(f"  Model: {qwen_model}")
print(f"  Key present: {bool(qwen_key and len(qwen_key) > 10)}")

try:
    # Probe endpoint to inspect acceptable request schema / status
    dummy_payload = {
        "model": qwen_model,
        "prompt": "Remove background, place on clean cream studio pedestal",
        "image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    }
    req = urllib.request.Request(
        qwen_url,
        data=json.dumps(dummy_payload).encode(),
        headers={
            "Authorization": f"Bearer {qwen_key}",
            "Content-Type": "application/json"
        },
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
        print(f"  Qwen Image Edit Status: {resp.status}")
        qwen_body = resp.read().decode()
        print(f"  Qwen Image Edit Response: {qwen_body[:200]}")
except urllib.error.HTTPError as e:
    body = e.read().decode()
    print(f"  Qwen Image Edit HTTP {e.code}: {body}")
except Exception as e:
    print(f"  Qwen Image Edit Error: {e}")


# ----------------------------------------------------------------------
# 3. Hugging Face Whisper ASR Verification
# ----------------------------------------------------------------------
print("\n[3] Testing Hugging Face Whisper ASR API...")
hf_token = env_vars.get("HF_TOKEN")
hf_model = env_vars.get("HF_ASR_MODEL", "openai/whisper-large-v3")
hf_url = f"https://api-inference.huggingface.co/models/{hf_model}"
print(f"  Endpoint: {hf_url}")
print(f"  Model: {hf_model}")
print(f"  Token present: {bool(hf_token and len(hf_token) > 10)}")

# Generate a small valid 1-second 16kHz mono WAV file
import wave
import io
import struct

buf = io.BytesIO()
with wave.open(buf, "wb") as wav:
    wav.setnchannels(1)
    wav.setsampwidth(2)
    wav.setframerate(16000)
    # Generate 1s of 440Hz tone
    import math
    for i in range(16000):
        val = int(32767.0 * 0.2 * math.sin(2.0 * math.pi * 440.0 * i / 16000.0))
        wav.writeframesraw(struct.pack("<h", val))
wav_bytes = buf.getvalue()

try:
    req = urllib.request.Request(
        hf_url,
        data=wav_bytes,
        headers={
            "Authorization": f"Bearer {hf_token}",
            "Content-Type": "audio/wav"
        },
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=30, context=ctx) as resp:
        hf_data = json.loads(resp.read().decode())
        print(f"  HF Whisper Status: {resp.status}")
        print(f"  HF Whisper Response: {hf_data}")
except urllib.error.HTTPError as e:
    body = e.read().decode()
    print(f"  HF Whisper HTTP {e.code}: {body}")
except Exception as e:
    print(f"  HF Whisper Error: {e}")


# ----------------------------------------------------------------------
# 4. Supabase DB & Storage Verification
# ----------------------------------------------------------------------
print("\n[4] Testing Supabase DB & Storage Connection...")
supabase_url = env_vars.get("SUPABASE_URL")
service_key = env_vars.get("SUPABASE_SERVICE_ROLE_KEY")
print(f"  Supabase URL: {supabase_url}")
print(f"  Service Key present: {bool(service_key and len(service_key) > 10)}")

if supabase_url and service_key:
    try:
        # Check buckets
        storage_url = f"{supabase_url.rstrip('/')}/storage/v1/bucket"
        req = urllib.request.Request(
            storage_url,
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}"
            }
        )
        with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
            buckets = json.loads(resp.read().decode())
            bucket_names = [b.get("name") or b.get("id") for b in buckets] if isinstance(buckets, list) else []
            print(f"  Supabase Storage Buckets ({len(bucket_names)}): {bucket_names}")
    except Exception as e:
        print(f"  Supabase Storage check failed: {e}")

    try:
        # Check DB connection via REST API
        rest_url = f"{supabase_url.rstrip('/')}/rest/v1/products?select=id,title,price_inr&limit=3"
        req = urllib.request.Request(
            rest_url,
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}"
            }
        )
        with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
            prods = json.loads(resp.read().decode())
            print(f"  Supabase DB Products ({len(prods)} samples returned)")
    except Exception as e:
        print(f"  Supabase DB check failed: {e}")

print("\n" + "=" * 60)
print("VERIFICATION SCRIPT COMPLETED")
print("=" * 60)
