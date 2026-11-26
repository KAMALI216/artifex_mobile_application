import os
import glob
from supabase import create_client

SUPABASE_URL = 'https://uzkiumreylhopzhvwfdi.supabase.co'
SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs'

client = create_client(SUPABASE_URL, SERVICE_KEY)

# 1. Local image directory
local_images = []
for p in glob.glob('assets/product-images/**', recursive=True):
    if os.path.isfile(p) and p.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')):
        local_images.append(p)

print(f"Found {len(local_images)} local image files.")

# 2. Check and upload to product-thumbs and product-enhanced
for fpath in local_images:
    fname = os.path.basename(fpath)
    mime = 'image/png' if fname.lower().endswith('.png') else 'image/jpeg'
    with open(fpath, 'rb') as f:
        file_bytes = f.read()
        
    for bucket in ['product-thumbs', 'product-enhanced']:
        try:
            # Upload with exact name
            client.storage.from_(bucket).upload(fname, file_bytes, {'contentType': mime, 'upsert': 'true'})
            print(f"Uploaded {fname} to {bucket}")
        except Exception as e:
            print(f"Note for {fname} in {bucket}: {e}")
            
    # Handle the specific case of 'Terracotta Diya Set..png' -> also provide 'Terracotta Diya Set.png'
    if fname == 'Terracotta Diya Set..png':
        alt_name = 'Terracotta Diya Set.png'
        for bucket in ['product-thumbs', 'product-enhanced']:
            try:
                client.storage.from_(bucket).upload(alt_name, file_bytes, {'contentType': mime, 'upsert': 'true'})
                print(f"Uploaded normalized {alt_name} to {bucket}")
            except Exception as e:
                print(f"Note for {alt_name} in {bucket}: {e}")

print("Storage sync complete!")
