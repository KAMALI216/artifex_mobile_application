const path = require('path');
const { createClient } = require(path.resolve(__dirname, '../apps/mobile/node_modules/@supabase/supabase-js'));

const SUPABASE_URL = 'https://uzkiumreylhopzhvwfdi.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function cleanStoragePath(rawPath, targetBucket) {
  if (!rawPath) return '';
  let cleaned = rawPath.trim().split('?')[0].trim();
  const urlPrefixMatch = cleaned.match(/https?:\/\/[^/]+\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+)/i);
  if (urlPrefixMatch) cleaned = urlPrefixMatch[2];
  cleaned = cleaned.replace(/^\/+/, '');
  const knownBuckets = ['product-thumbs', 'product-originals', 'product-enhanced', 'avatars'];
  let stripped = true;
  while (stripped) {
    stripped = false;
    for (const b of knownBuckets) {
      const prefix = `${b}/`;
      if (cleaned.startsWith(prefix)) {
        cleaned = cleaned.substring(prefix.length).replace(/^\/+/, '');
        stripped = true;
        break;
      }
    }
  }
  return cleaned.trim();
}

function getSafePublicUrl(bucket, path) {
  const cleaned = cleanStoragePath(path, bucket);
  if (!cleaned) return null;
  const { data } = supabase.storage.from(bucket).getPublicUrl(cleaned);
  return data?.publicUrl ? encodeURI(decodeURI(data.publicUrl)) : null;
}

async function getSafeSignedUrl(bucket, path) {
  const cleaned = cleanStoragePath(path, bucket);
  if (!cleaned) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(cleaned, 3600);
  if (error || !data?.signedUrl) return null;
  return encodeURI(decodeURI(data.signedUrl));
}

async function timeFetch(url) {
  const start = Date.now();
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const duration = Date.now() - start;
    return { ok: res.ok, status: res.status, duration, error: null };
  } catch (err) {
    return { ok: false, status: 0, duration: Date.now() - start, error: err.message };
  }
}

async function runBenchmark() {
  console.log('================================================================');
  console.log('ARTIFEX PRODUCT IMAGE RETRIEVAL & PERFORMANCE BENCHMARK');
  console.log('Target: ' + SUPABASE_URL);
  console.log('Timestamp: ' + new Date().toISOString());
  console.log('================================================================\n');

  // Fetch all products with product_images
  const { data: products, error } = await supabase
    .from('products')
    .select(`
      id,
      title,
      status,
      product_images (
        id,
        original_path,
        enhanced_path,
        thumb_path,
        is_primary,
        position
      )
    `)
    .order('created_at', { ascending: false });

  if (error || !products) {
    console.error('Failed to query products:', error?.message);
    process.exit(1);
  }

  console.log(`Retrieved ${products.length} products from database.\n`);

  let successCount = 0;
  let totalTested = 0;
  const latencies = [];
  const results = [];

  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    const title = typeof p.title === 'object' ? p.title.en : p.title;
    const images = Array.isArray(p.product_images) ? p.product_images : [];

    // Resolve primary image
    const primaryImg =
      images.find((img) => img.thumb_path && img.is_primary) ||
      images.find((img) => img.is_primary) ||
      images.find((img) => img.thumb_path) ||
      images[0] ||
      null;

    let resolvedUrl = null;
    let sourceBucket = 'none';

    if (primaryImg) {
      // 1. Try product-thumbs (Priority 1)
      if (primaryImg.thumb_path) {
        resolvedUrl = getSafePublicUrl('product-thumbs', primaryImg.thumb_path);
        sourceBucket = 'product-thumbs';
      }
      // 2. Try product-enhanced (Priority 2)
      if (!resolvedUrl && primaryImg.enhanced_path) {
        resolvedUrl = getSafePublicUrl('product-enhanced', primaryImg.enhanced_path);
        sourceBucket = 'product-enhanced';
      }
      // 3. Try product-originals (Priority 3)
      if (!resolvedUrl && primaryImg.original_path) {
        resolvedUrl = await getSafeSignedUrl('product-originals', primaryImg.original_path);
        sourceBucket = 'product-originals';
      }
    }

    totalTested++;
    if (resolvedUrl) {
      const probe = await timeFetch(resolvedUrl);
      if (probe.ok) {
        successCount++;
        latencies.push(probe.duration);
        results.push({
          index: i + 1,
          title,
          status: 'SUCCESS',
          httpStatus: probe.status,
          duration: probe.duration,
          bucket: sourceBucket,
          url: resolvedUrl.substring(0, 90) + '...',
        });
        console.log(`[PASS] #${i + 1} "${title}" -> 200 OK (${probe.duration}ms) [${sourceBucket}]`);
      } else {
        // Fallback probe to original signed URL if thumbnail gave error
        if (primaryImg?.original_path) {
          const fallbackSigned = await getSafeSignedUrl('product-originals', primaryImg.original_path);
          if (fallbackSigned) {
            const fbProbe = await timeFetch(fallbackSigned);
            if (fbProbe.ok) {
              successCount++;
              latencies.push(fbProbe.duration);
              console.log(`[PASS via Fallback] #${i + 1} "${title}" -> 200 OK (${fbProbe.duration}ms) [product-originals fallback]`);
              continue;
            }
          }
        }
        results.push({
          index: i + 1,
          title,
          status: 'FAILED',
          httpStatus: probe.status,
          duration: probe.duration,
          bucket: sourceBucket,
        });
        console.log(`[FAIL] #${i + 1} "${title}" -> HTTP ${probe.status} (${probe.duration}ms)`);
      }
    } else {
      results.push({
        index: i + 1,
        title,
        status: 'NO_IMAGE',
        duration: 0,
        bucket: 'none',
      });
      console.log(`[SKIP] #${i + 1} "${title}" -> No image associated`);
    }
  }

  latencies.sort((a, b) => a - b);
  const avgLatency = latencies.length ? (latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(1) : 0;
  const p95Latency = latencies.length ? latencies[Math.floor(latencies.length * 0.95)] : 0;
  const minLatency = latencies.length ? latencies[0] : 0;
  const maxLatency = latencies.length ? latencies[latencies.length - 1] : 0;
  const successRate = totalTested ? ((successCount / totalTested) * 100).toFixed(1) : 0;

  console.log('\n================================================================');
  console.log('BENCHMARK SUMMARY & PERFORMANCE SCORECARD');
  console.log('================================================================');
  console.log(`Total Products Tested:       ${totalTested}`);
  console.log(`Successful Image Loads:      ${successCount}`);
  console.log(`Failed Image Loads:          ${totalTested - successCount}`);
  console.log(`Image Retrieval Success Rate: ${successRate}%`);
  console.log(`Average Load Latency:        ${avgLatency} ms`);
  console.log(`Minimum Latency:             ${minLatency} ms`);
  console.log(`P95 Latency:                 ${p95Latency} ms`);
  console.log(`Maximum Latency:             ${maxLatency} ms`);
  console.log('================================================================\n');

  // Verify critical named products
  const criticalProducts = [
    'Channapatna Wooden Toy Set',
    'Wooden Animal Figurine Collection',
    'Madhubani Tree of Life Artwork',
    'Terracotta Flower Pot',
    'Wall painting',
    'Terracotta Clay Pot'
  ];

  console.log('CRITICAL USER-SPECIFIED PRODUCT VERIFICATION:');
  for (const name of criticalProducts) {
    const match = results.find(r => r.title.toLowerCase().includes(name.toLowerCase()));
    if (match) {
      console.log(`  ✓ ${name}: ${match.status} (${match.duration}ms, bucket: ${match.bucket})`);
    } else {
      console.log(`  - ${name}: (Not present in database by exact name)`);
    }
  }
}

runBenchmark().catch(console.error);
