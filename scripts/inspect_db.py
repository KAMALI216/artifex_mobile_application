import asyncio
import asyncpg
import json

async def inspect():
    db_url = 'postgresql://postgres:Kamali%40216%23123@db.uzkiumreylhopzhvwfdi.supabase.co:5432/postgres'
    conn = await asyncpg.connect(db_url)
    
    print('--- DEMO PAIRS ---')
    pairs = [
        ('Jesse', 'Julaiha'),
        ('Kamali', 'Yasmin'),
        ('KAVYA', 'Raja'),
        ('Sathya', 'Kumar'),
        ('Tharani', 'Prakash')
    ]
    for m_name, b_name in pairs:
        m_row = await conn.fetchrow('SELECT p.id, p.full_name, p.role, a.craft_type, a.craft_cluster FROM profiles p LEFT JOIN artisan_profiles a ON a.profile_id = p.id WHERE p.full_name ILIKE $1', f'%{m_name}%')
        b_row = await conn.fetchrow('SELECT p.id, p.full_name, p.role, b.business_name, b.buyer_type FROM profiles p LEFT JOIN buyer_profiles b ON b.profile_id = p.id WHERE p.full_name ILIKE $1', f'%{b_name}%')
        print(f'Maker: {m_name} -> {dict(m_row) if m_row else None}')
        print(f'Buyer: {b_name} -> {dict(b_row) if b_row else None}')
        
    print('\n--- TABLE COUNTS ---')
    for table in ['conversations', 'messages', 'notifications', 'rfqs', 'rfq_quotes', 'orders']:
        cnt = await conn.fetchval(f'SELECT count(*) FROM {table}')
        print(f'{table}: {cnt}')
        
    print('\n--- EXISTING POLICIES ---')
    pols = await conn.fetch('''
        SELECT tablename, policyname, cmd, permissive, roles, qual, with_check 
        FROM pg_policies 
        WHERE tablename IN ('conversations', 'messages', 'notifications', 'rfqs', 'rfq_quotes')
        ORDER BY tablename, policyname
    ''')
    for p in pols:
        print(f"{p['tablename']} | {p['policyname']} | {p['cmd']}")
        print(f"   USING: {p['qual']}")
        print(f"   WITH CHECK: {p['with_check']}")

    print('\n--- EXISTING TRIGGERS ---')
    trigs = await conn.fetch('''
        SELECT event_object_table, trigger_name, event_manipulation
        FROM information_schema.triggers
        WHERE event_object_table IN ('conversations', 'messages', 'notifications', 'rfqs', 'rfq_quotes', 'orders')
        ORDER BY event_object_table, trigger_name
    ''')
    for t in trigs:
        print(f"{t['event_object_table']} | {t['trigger_name']} | {t['event_manipulation']}")
        
    await conn.close()

if __name__ == '__main__':
    asyncio.run(inspect())
