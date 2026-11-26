const fs = require('fs');
const path = require('path');
const { createClient } = require(path.join(__dirname, '../apps/mobile/node_modules/@supabase/supabase-js'));

const url = 'https://uzkiumreylhopzhvwfdi.supabase.co';
const serviceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs';

const supabase = createClient(url, serviceKey);

async function syncDiya() {
  const file = path.join(__dirname, '../assets/product-images/Terracotta Diya Set..png');
  if (fs.existsSync(file)) {
    const buf = fs.readFileSync(file);
    const res1 = await supabase.storage.from('product-thumbs').upload('Terracotta Diya Set.png', buf, { contentType: 'image/png', upsert: true });
    console.log('Upload Terracotta Diya Set.png result:', res1);
    const res2 = await supabase.storage.from('product-enhanced').upload('Terracotta Diya Set.png', buf, { contentType: 'image/png', upsert: true });
    console.log('Upload to enhanced result:', res2);
  }
}

syncDiya().catch(console.error);
