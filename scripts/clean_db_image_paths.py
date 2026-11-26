import asyncio
import asyncpg

DB_URL = 'postgresql://postgres:Kamali%40216%23123@db.uzkiumreylhopzhvwfdi.supabase.co:5432/postgres'

async def update_paths():
    conn = await asyncpg.connect(DB_URL)
    
    # 1. Inspect rows with bucket prefixes
    rows = await conn.fetch('''
        SELECT id, product_id, original_path, enhanced_path, thumb_path
        FROM product_images
        WHERE original_path LIKE 'product-%' OR thumb_path LIKE 'product-%'
    ''')
    print(f"Found {len(rows)} rows with redundant bucket prefixes.")
    
    for r in rows:
        orig = r['original_path']
        if orig and orig.startswith('product-originals/'):
            orig = orig[len('product-originals/'):]
        if orig and orig.startswith('product-thumbs/'):
            orig = orig[len('product-thumbs/'):]
            
        thmb = r['thumb_path']
        if thmb and thmb.startswith('product-thumbs/'):
            thmb = thmb[len('product-thumbs/'):]
        if thmb and thmb.startswith('product-originals/'):
            thmb = thmb[len('product-originals/'):]
            
        enh = r['enhanced_path']
        if not enh and thmb:
            enh = thmb
            
        print(f"Updating image {r['id']}: orig='{orig}', enh='{enh}', thmb='{thmb}'")
        await conn.execute('''
            UPDATE product_images
            SET original_path = $1, enhanced_path = $2, thumb_path = $3
            WHERE id = $4
        ''', orig, enh, thmb, r['id'])
        
    print("Database image paths successfully updated!")
    await conn.close()

if __name__ == '__main__':
    asyncio.run(update_paths())
