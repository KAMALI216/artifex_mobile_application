import asyncio
import asyncpg
import json
from supabase import create_client

DB_URL = 'postgresql://postgres:Kamali%40216%23123@db.uzkiumreylhopzhvwfdi.supabase.co:5432/postgres'
SUPABASE_URL = 'https://uzkiumreylhopzhvwfdi.supabase.co'
SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs'

async def check():
    conn = await asyncpg.connect(DB_URL)
    client = create_client(SUPABASE_URL, SERVICE_KEY)
    
    rows = await conn.fetch('''
        SELECT p.id as product_id, p.title, p.artisan_id,
               pi.id as image_id, pi.original_path, pi.enhanced_path, pi.thumb_path
        FROM products p
        LEFT JOIN product_images pi ON pi.product_id = p.id
        ORDER BY p.title->>'en'
    ''')
    
    print(f"Total product rows: {len(rows)}")
    for r in rows:
        title = r['title'].get('en') if isinstance(r['title'], dict) else (json.loads(r['title']).get('en') if isinstance(r['title'], str) and r['title'].startswith('{') else str(r['title']))
        print(f"\nProduct: {title}")
        print(f"  Artisan ID: {r['artisan_id']}")
        print(f"  Orig: {r['original_path']}")
        print(f"  Enh:  {r['enhanced_path']}")
        print(f"  Thmb: {r['thumb_path']}")
        
    await conn.close()

if __name__ == '__main__':
    asyncio.run(check())
