import asyncio
import asyncpg
import json
import os
from supabase import create_client

DB_URL = 'postgresql://postgres:Kamali%40216%23123@db.uzkiumreylhopzhvwfdi.supabase.co:5432/postgres'
SUPABASE_URL = 'https://uzkiumreylhopzhvwfdi.supabase.co'
SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs'

async def main():
    conn = await asyncpg.connect(DB_URL)
    
    print('=== PRODUCTS & PRODUCT_IMAGES IN DATABASE ===')
    rows = await conn.fetch('''
        SELECT p.id as product_id, p.title, p.artisan_id,
               pi.id as image_id, pi.original_path, pi.enhanced_path, pi.thumb_path, pi.is_primary
        FROM products p
        LEFT JOIN product_images pi ON pi.product_id = p.id
        ORDER BY p.title->>'en'
    ''')
    for r in rows:
        title = r['title'].get('en') if isinstance(r['title'], dict) else (json.loads(r['title']).get('en') if isinstance(r['title'], str) and r['title'].startswith('{') else str(r['title']))
        print(f"Product: {title} ({r['product_id']})")
        print(f"   ImageID: {r['image_id']}")
        print(f"   orig: {r['original_path']}")
        print(f"   enh:  {r['enhanced_path']}")
        print(f"   thmb: {r['thumb_path']}")
    
    await conn.close()
    
    print('\n=== STORAGE BUCKET CONTENTS ===')
    client = create_client(SUPABASE_URL, SERVICE_KEY)
    for b in ['product-originals', 'product-enhanced', 'product-thumbs']:
        print(f"\n--- Bucket: {b} ---")
        try:
            files = client.storage.from_(b).list()
            for f in files:
                name = f.get('name')
                print(f"   [root] {name} (is_dir: {f.get('id') is None})")
                # If folder, list subfolder
                if f.get('id') is None or '.' not in name:
                    try:
                        subfiles = client.storage.from_(b).list(name)
                        for sf in subfiles:
                            print(f"       -> {name}/{sf.get('name')}")
                            if sf.get('id') is None or '.' not in sf.get('name', ''):
                                try:
                                    subsub = client.storage.from_(b).list(f"{name}/{sf.get('name')}")
                                    for ssf in subsub:
                                        print(f"           -> {name}/{sf.get('name')}/{ssf.get('name')}")
                                except Exception:
                                    pass
                    except Exception as e:
                        print(f"       error listing {name}: {e}")
        except Exception as e:
            print(f"   Error listing bucket {b}: {e}")

if __name__ == '__main__':
    asyncio.run(main())
