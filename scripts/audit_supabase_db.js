const fs = require('fs');
const path = require('path');
const { createClient } = require(path.join(__dirname, '../apps/mobile/node_modules/@supabase/supabase-js'));

const supabaseUrl = 'https://uzkiumreylhopzhvwfdi.supabase.co';
const serviceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs';

const supabase = createClient(supabaseUrl, serviceKey);

async function runAudit() {
  console.log('=== SUPABASE DATABASE & SCHEMA AUDIT ===\n');

  const tablesToCheck = [
    'profiles',
    'artisan_profiles',
    'buyer_profiles',
    'categories',
    'products',
    'product_images',
    'orders',
    'order_events',
    'messages',
    'conversations',
    'notifications',
    'rfqs',
    'quotes',
    'voice_notes',
    'reviews',
    'cooperative_orders',
    'cooperative_shares',
    'offers'
  ];

  const tableStats = {};

  for (const table of tablesToCheck) {
    try {
      const { data, count, error } = await supabase
        .from(table)
        .select('*', { count: 'exact', head: false })
        .limit(3);

      if (error) {
        tableStats[table] = { status: 'ERROR', error: error.message };
      } else {
        const { count: exactCount } = await supabase.from(table).select('*', { count: 'exact', head: true });
        tableStats[table] = {
          status: 'EXISTS',
          count: exactCount,
          columns: data && data[0] ? Object.keys(data[0]) : '(empty table)'
        };
      }
    } catch (e) {
      tableStats[table] = { status: 'EXCEPTION', error: e.message };
    }
  }

  console.log('TABLE COUNTS & COLUMNS:');
  for (const [t, info] of Object.entries(tableStats)) {
    console.log(`- ${t}: [${info.status}] count=${info.count ?? 'N/A'}`);
    if (info.columns && Array.isArray(info.columns)) {
      console.log(`  Columns (${info.columns.length}): ${info.columns.join(', ')}`);
    } else if (info.error) {
      console.log(`  Error: ${info.error}`);
    }
  }

  console.log('\n=== INTEGRITY & ORPHAN CHECKS ===');

  // 1. Check for orphaned product_images (product_id not in products)
  const { data: allImages } = await supabase.from('product_images').select('id, product_id, original_path, thumb_path, enhanced_path');
  const { data: allProducts } = await supabase.from('products').select('id, artisan_id, category_id, status, title');
  const productIds = new Set((allProducts || []).map(p => p.id));
  const orphanedImages = (allImages || []).filter(img => !productIds.has(img.product_id));
  console.log(`Total Products: ${allProducts ? allProducts.length : 0}`);
  console.log(`Total Product Images: ${allImages ? allImages.length : 0}`);
  console.log(`Orphaned Product Images: ${orphanedImages.length}`);

  // 2. Check for products with invalid artisan_id
  const { data: allArtisans } = await supabase.from('profiles').select('id, role');
  const profileIds = new Set((allArtisans || []).map(a => a.id));
  const orphanedProducts = (allProducts || []).filter(p => !profileIds.has(p.artisan_id));
  console.log(`Orphaned Products (invalid artisan_id): ${orphanedProducts.length}`);

  // 3. Check for orders integrity
  const { data: allOrders } = await supabase.from('orders').select('id, buyer_id, artisan_id, product_id, status, total_amount_inr');
  console.log(`Total Orders: ${allOrders ? allOrders.length : 0}`);
  if (allOrders && allOrders.length > 0) {
    const orphanedOrders = allOrders.filter(o => !profileIds.has(o.buyer_id) || !profileIds.has(o.artisan_id) || !productIds.has(o.product_id));
    console.log(`Orphaned Orders: ${orphanedOrders.length}`);
    const statusCounts = {};
    allOrders.forEach(o => { statusCounts[o.status] = (statusCounts[o.status] || 0) + 1; });
    console.log('Order status distribution:', statusCounts);
  }

  // 4. Check order_events integrity
  const orderIds = new Set((allOrders || []).map(o => o.id));
  const { data: allEvents } = await supabase.from('order_events').select('id, order_id, to_status, created_at');
  console.log(`Total Order Events: ${allEvents ? allEvents.length : 0}`);
  const orphanedEvents = (allEvents || []).filter(e => !orderIds.has(e.order_id));
  console.log(`Orphaned Order Events: ${orphanedEvents.length}`);

  // 5. Check categories
  const { data: allCategories } = await supabase.from('categories').select('id, name, slug');
  console.log(`Total Categories: ${allCategories ? allCategories.length : 0}`);
  (allCategories || []).forEach(c => console.log(`  - ${c.slug}: ${typeof c.name === 'object' ? c.name.en : c.name} (${c.id})`));

  console.log('\n=== STORAGE AUDIT ===');
  const buckets = ['product-originals', 'product-enhanced', 'product-thumbs', 'avatars'];
  for (const b of buckets) {
    const { data: files, error } = await supabase.storage.from(b).list('', { limit: 100 });
    if (error) {
      console.log(`Bucket '${b}': ERROR (${error.message})`);
    } else {
      console.log(`Bucket '${b}': ${files.length} root items (files/folders)`);
    }
  }

  // 6. Check images mapping in product_images vs actual storage existence
  console.log('\n=== PRODUCT IMAGES TO STORAGE VERIFICATION ===');
  let validThumbCount = 0;
  let missingThumbCount = 0;
  let validOrigCount = 0;
  let missingOrigCount = 0;
  let validEnhCount = 0;
  let missingEnhCount = 0;

  for (const img of (allImages || [])) {
    // Check thumb
    if (img.thumb_path) {
      const cleanThumb = img.thumb_path.replace(/^product-thumbs\//, '');
      const folder = cleanThumb.includes('/') ? cleanThumb.split('/').slice(0, -1).join('/') : '';
      const fname = cleanThumb.includes('/') ? cleanThumb.split('/').pop() : cleanThumb;
      const { data: listData } = await supabase.storage.from('product-thumbs').list(folder, { search: fname });
      if (listData && listData.some(f => f.name.toLowerCase() === fname.toLowerCase())) {
        validThumbCount++;
      } else {
        missingThumbCount++;
        // console.log(`Missing thumb in product-thumbs: ${img.thumb_path}`);
      }
    }
    // Check original
    if (img.original_path) {
      const cleanOrig = img.original_path.replace(/^product-originals\//, '');
      const folder = cleanOrig.includes('/') ? cleanOrig.split('/').slice(0, -1).join('/') : '';
      const fname = cleanOrig.includes('/') ? cleanOrig.split('/').pop() : cleanOrig;
      const { data: listData } = await supabase.storage.from('product-originals').list(folder, { search: fname });
      if (listData && listData.some(f => f.name.toLowerCase() === fname.toLowerCase())) {
        validOrigCount++;
      } else {
        missingOrigCount++;
      }
    }
    // Check enhanced
    if (img.enhanced_path) {
      const cleanEnh = img.enhanced_path.replace(/^product-enhanced\//, '');
      const folder = cleanEnh.includes('/') ? cleanEnh.split('/').slice(0, -1).join('/') : '';
      const fname = cleanEnh.includes('/') ? cleanEnh.split('/').pop() : cleanEnh;
      const { data: listData } = await supabase.storage.from('product-enhanced').list(folder, { search: fname });
      if (listData && listData.some(f => f.name.toLowerCase() === fname.toLowerCase())) {
        validEnhCount++;
      } else {
        missingEnhCount++;
      }
    }
  }

  console.log(`Thumbnails: ${validThumbCount} exist in product-thumbs, ${missingThumbCount} missing`);
  console.log(`Originals:  ${validOrigCount} exist in product-originals, ${missingOrigCount} missing`);
  console.log(`Enhanced:   ${validEnhCount} exist in product-enhanced, ${missingEnhCount} missing`);

  // Write results to JSON for deeper inspection
  fs.writeFileSync(path.join(__dirname, 'audit_db_results.json'), JSON.stringify({
    tableStats,
    productCount: allProducts?.length,
    imageCount: allImages?.length,
    orderCount: allOrders?.length,
    orphanedImages: orphanedImages.length,
    orphanedProducts: orphanedProducts.length,
    orphanedOrders: orphanedOrders?.length || 0,
    storageStats: {
      validThumbCount, missingThumbCount,
      validOrigCount, missingOrigCount,
      validEnhCount, missingEnhCount
    }
  }, null, 2));

  console.log('\n[PASS] Database audit data collected and saved to scripts/audit_db_results.json');
}

runAudit().catch(console.error);
