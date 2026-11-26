const path = require('path');
const { createClient } = require(path.join(__dirname, '../apps/mobile/node_modules/@supabase/supabase-js'));

const supabaseUrl = 'https://uzkiumreylhopzhvwfdi.supabase.co';
const serviceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs';

const supabase = createClient(supabaseUrl, serviceKey);

async function runScreenQueryAudit() {
  console.log('================================================================');
  console.log('   ARTIFEX COMPLETE DATA RETRIEVAL & SCREEN INTEGRATION AUDIT  ');
  console.log('================================================================\n');

  const KAMALI_ARTISAN_ID = '2ddb8831-74ca-4791-9000-465ad36b26e2';
  const RAJA_BUYER_ID = '40071e55-f704-4396-a580-d30e105d7bc8';

  const testResults = [];

  function recordTest(name, passed, details) {
    testResults.push({ name, passed, details });
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}: ${details}`);
  }

  // 1. Artisan Profile Retrieval
  try {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*, artisan_profiles(*)')
      .eq('id', KAMALI_ARTISAN_ID)
      .single();
    if (error || !profile) {
      recordTest('Artisan Profile Fetch', false, error?.message || 'Profile not found');
    } else {
      recordTest('Artisan Profile Fetch', true, `Retrieved profile for ${profile.full_name} (${profile.role}), cluster: ${profile.artisan_profiles?.[0]?.craft_cluster}`);
    }
  } catch (e) {
    recordTest('Artisan Profile Fetch', false, e.message);
  }

  // 2. Buyer Profile Retrieval
  try {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*, buyer_profiles(*)')
      .eq('id', RAJA_BUYER_ID)
      .single();
    if (error || !profile) {
      recordTest('Buyer Profile Fetch', false, error?.message || 'Profile not found');
    } else {
      recordTest('Buyer Profile Fetch', true, `Retrieved profile for ${profile.full_name} (${profile.role}), business: ${profile.buyer_profiles?.[0]?.business_name}`);
    }
  } catch (e) {
    recordTest('Buyer Profile Fetch', false, e.message);
  }

  // 3. Artisan Products Retrieval (My Products screen)
  try {
    const { data: products, error } = await supabase
      .from('products')
      .select(`
        id,
        status,
        title,
        description,
        craft_story,
        price_inr,
        stock_qty,
        moq,
        category:categories(name, slug, icon),
        product_images(id, product_id, original_path, enhanced_path, thumb_path, is_primary, position)
      `)
      .eq('artisan_id', KAMALI_ARTISAN_ID)
      .order('created_at', { ascending: false });

    if (error) {
      recordTest('Artisan Products Fetch', false, error.message);
    } else {
      recordTest('Artisan Products Fetch', true, `Retrieved ${products.length} products for artisan Kamali`);
    }
  } catch (e) {
    recordTest('Artisan Products Fetch', false, e.message);
  }

  // 4. Buyer Catalog Retrieval (Discover / Marketplace screen)
  try {
    const { data: buyerProds, error } = await supabase
      .from('products')
      .select(`
        id,
        title,
        description,
        craft_story,
        price_inr,
        moq,
        stock_qty,
        lead_time_days,
        tags,
        attributes,
        category:categories(id, name, slug, icon),
        artisan:profiles!products_artisan_id_fkey(
          id,
          full_name,
          state,
          district,
          artisan_profiles(craft_cluster, rating_avg, rating_count, gi_certified, verified)
        ),
        product_images(id, original_path, enhanced_path, thumb_path, is_primary, position)
      `)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      recordTest('Buyer Catalog Fetch', false, error.message);
    } else {
      recordTest('Buyer Catalog Fetch', true, `Retrieved ${buyerProds.length} published products with full artisan and image joins`);
    }
  } catch (e) {
    recordTest('Buyer Catalog Fetch', false, e.message);
  }

  // 5. Product Details Fetch with Gallery Images
  try {
    const { data: sampleProduct } = await supabase.from('products').select('id').eq('status', 'published').limit(1).single();
    if (!sampleProduct) {
      recordTest('Product Details Fetch', false, 'No published product found');
    } else {
      const { data: detail, error } = await supabase
        .from('products')
        .select(`
          id,
          title,
          description,
          craft_story,
          price_inr,
          stock_qty,
          moq,
          lead_time_days,
          tags,
          attributes,
          category:categories(name, slug, icon),
          artisan:profiles!products_artisan_id_fkey(
            id,
            full_name,
            state,
            district,
            artisan_profiles(craft_cluster, rating_avg, rating_count, gi_certified)
          ),
          product_images(id, original_path, enhanced_path, thumb_path, is_primary, position)
        `)
        .eq('id', sampleProduct.id)
        .single();

      if (error || !detail) {
        recordTest('Product Details Fetch', false, error?.message || 'Detail null');
      } else {
        recordTest('Product Details Fetch', true, `Retrieved product details for ID ${detail.id} with ${detail.product_images.length} images`);
      }
    }
  } catch (e) {
    recordTest('Product Details Fetch', false, e.message);
  }

  // 6. Artisan Orders Fetch with Order Items & Events
  try {
    const { data: artisanOrders, error } = await supabase
      .from('orders')
      .select(`
        id,
        status,
        buyer_id,
        subtotal,
        shipping,
        total,
        tracking_no,
        carrier,
        created_at,
        expected_delivery,
        buyer:profiles!orders_buyer_id_fkey(id, full_name, phone, state, district),
        order_items(
          id,
          qty,
          unit_price,
          product_id,
          product:products(
            id,
            title,
            product_images(original_path, thumb_path, is_primary)
          )
        ),
        order_events(status, created_at, note)
      `)
      .limit(10);

    if (error) {
      recordTest('Artisan Orders Fetch', false, error.message);
    } else {
      recordTest('Artisan Orders Fetch', true, `Retrieved ${artisanOrders.length} orders with buyer profile, items, products, and fulfillment events`);
    }
  } catch (e) {
    recordTest('Artisan Orders Fetch', false, e.message);
  }

  // 7. Buyer Orders Fetch (All Orders with Detailed Progress)
  try {
    const { data: buyerOrders, error } = await supabase
      .from('orders')
      .select(`
        id,
        status,
        artisan_id,
        subtotal,
        shipping,
        total,
        tracking_no,
        carrier,
        created_at,
        expected_delivery,
        artisan:profiles!orders_artisan_id_fkey(id, full_name, state, district),
        order_items(
          id,
          qty,
          unit_price,
          product:products(
            id,
            title,
            category:categories(name, slug),
            product_images(id, thumb_path, enhanced_path, original_path, is_primary)
          )
        ),
        order_events(status, created_at, note)
      `)
      .limit(10);

    if (error) {
      recordTest('Buyer Orders Fetch', false, error.message);
    } else {
      recordTest('Buyer Orders Fetch', true, `Retrieved ${buyerOrders.length} buyer orders with artisan profile and 6-stage order timeline`);
    }
  } catch (e) {
    recordTest('Buyer Orders Fetch', false, e.message);
  }

  // 8. RFQ and RFQ Quotes Retrieval
  try {
    const { data: rfqs, error } = await supabase
      .from('rfqs')
      .select(`
        id,
        title,
        qty,
        target_price,
        needed_by,
        status,
        spec,
        buyer:profiles!rfqs_buyer_id_fkey(id, full_name),
        category:categories(name, slug),
        rfq_quotes(
          id,
          unit_price,
          qty,
          lead_time_days,
          note,
          status,
          artisan:profiles!rfq_quotes_artisan_id_fkey(id, full_name)
        )
      `)
      .order('created_at', { ascending: false });

    if (error) {
      recordTest('RFQ Lifecycle Fetch', false, error.message);
    } else {
      recordTest('RFQ Lifecycle Fetch', true, `Retrieved ${rfqs.length} RFQs with quotes, buyer info, and artisan quotations`);
    }
  } catch (e) {
    recordTest('RFQ Lifecycle Fetch', false, e.message);
  }

  // 9. Conversations and Messaging Retrieval
  try {
    const { data: convs, error } = await supabase
      .from('conversations')
      .select(`
        id,
        buyer:profiles!conversations_buyer_id_fkey(id, full_name, avatar_url),
        artisan:profiles!conversations_artisan_id_fkey(id, full_name, avatar_url),
        messages(id, sender_id, body, created_at, read_at)
      `);

    if (error) {
      recordTest('Messaging & Conversations Fetch', false, error.message);
    } else {
      recordTest('Messaging & Conversations Fetch', true, `Retrieved ${convs.length} conversation threads with participant profiles`);
    }
  } catch (e) {
    recordTest('Messaging & Conversations Fetch', false, e.message);
  }

  // 10. Notifications Retrieval
  try {
    const { data: notifications, error } = await supabase
      .from('notifications')
      .select('id, user_id, type, payload, read_at, created_at')
      .limit(10);

    if (error) {
      recordTest('Notifications Fetch', false, error.message);
    } else {
      recordTest('Notifications Fetch', true, `Retrieved notifications sample (${notifications.length} rows)`);
    }
  } catch (e) {
    recordTest('Notifications Fetch', false, e.message);
  }

  // 11. Voice Notes Retrieval
  try {
    const { data: voiceNotes, error } = await supabase
      .from('voice_notes')
      .select('id, artisan_id, detected_language, transcript, duration_s');

    if (error) {
      recordTest('Voice Notes Retrieval', false, error.message);
    } else {
      recordTest('Voice Notes Retrieval', true, `Retrieved ${voiceNotes.length} voice notes with transcripts`);
    }
  } catch (e) {
    recordTest('Voice Notes Retrieval', false, e.message);
  }

  console.log('\n================================================================');
  console.log(`AUDIT SUMMARY: ${testResults.filter(t => t.passed).length} / ${testResults.length} tests passed.`);
  console.log('================================================================');
}

runScreenQueryAudit().catch(console.error);
