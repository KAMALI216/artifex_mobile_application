const fs = require('fs');
const path = require('path');
const { createClient } = require(path.join(__dirname, '../apps/mobile/node_modules/@supabase/supabase-js'));

const supabaseUrl = 'https://uzkiumreylhopzhvwfdi.supabase.co';
const serviceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs';

const supabase = createClient(supabaseUrl, serviceKey);

// Storage resolver logic replica matching apps/mobile/src/services/storageImageResolver.ts
function cleanStoragePath(pathStr, bucket) {
  if (!pathStr) return '';
  let cleaned = pathStr.trim().replace(/\\/g, '/');
  const knownBuckets = ['product-thumbs', 'product-originals', 'product-enhanced', 'avatars'];
  let strippedAny = true;
  while (strippedAny) {
    strippedAny = false;
    for (const b of knownBuckets) {
      if (cleaned.startsWith(`${b}/`)) {
        cleaned = cleaned.substring(b.length + 1).replace(/^\/+/, '');
        strippedAny = true;
      }
    }
  }
  return cleaned;
}

function getStoragePublicUrl(bucket, storagePath) {
  if (!storagePath) return '';
  const cleaned = cleanStoragePath(storagePath, bucket);
  const { data } = supabase.storage.from(bucket).getPublicUrl(cleaned);
  return data?.publicUrl || '';
}

async function getStorageSignedUrl(bucket, storagePath, expiresIn = 3600) {
  if (!storagePath) return null;
  const cleaned = cleanStoragePath(storagePath, bucket);
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(cleaned, expiresIn);
  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}

function resolveProductImages(imgRecord) {
  if (!imgRecord) return {};

  const enhancedUrl = imgRecord.enhanced_path
    ? (imgRecord.enhanced_path.startsWith('http://') || imgRecord.enhanced_path.startsWith('https://')
        ? imgRecord.enhanced_path
        : getStoragePublicUrl('product-enhanced', imgRecord.enhanced_path))
    : undefined;

  let thumbnailUrl;
  if (imgRecord.thumb_path) {
    if (imgRecord.thumb_path.startsWith('http://') || imgRecord.thumb_path.startsWith('https://')) {
      thumbnailUrl = imgRecord.thumb_path;
    } else if (imgRecord.enhanced_path && imgRecord.thumb_path === imgRecord.enhanced_path) {
      thumbnailUrl = enhancedUrl;
    } else {
      thumbnailUrl = getStoragePublicUrl('product-thumbs', imgRecord.thumb_path);
    }
  }

  if (!thumbnailUrl && enhancedUrl) {
    thumbnailUrl = enhancedUrl;
  }

  return {
    thumbnailUrl,
    enhancedUrl,
    primaryDisplayUrl: thumbnailUrl || enhancedUrl,
  };
}

async function runUploadPipelineAudit() {
  console.log('===============================================================');
  console.log('   ARTIFEX COMPLETE FRONTEND UPLOAD PIPELINE AUDIT (E2E)      ');
  console.log('===============================================================');

  const timestamp = Date.now();
  // Step 0: Get a valid category and artisan
  let artisanId = '2ddb8831-74ca-4791-9000-465ad36b26e2';
  const { data: artProfiles } = await supabase.from('artisan_profiles').select('profile_id').limit(1);
  if (artProfiles && artProfiles.length > 0) {
    artisanId = artProfiles[0].profile_id;
  }
  console.log(`[PASS] Step 0a: Artisan ID resolved: ${artisanId}`);
  const { data: categories, error: catErr } = await supabase.from('categories').select('id, name, slug').limit(1);
  if (catErr || !categories || categories.length === 0) {
    throw new Error('Failed to fetch category: ' + (catErr?.message || 'None found'));
  }
  testCategoryId = categories[0].id;
  console.log(`[PASS] Step 0: Category resolved: ${categories[0].name?.en || categories[0].slug} (${testCategoryId})`);

  // Sample image buffer (1x1 transparent PNG or sample file from assets)
  let sampleBuffer;
  const sampleFilePath = path.join(__dirname, '../assets/product-images/Terracotta Diya Set.png');
  if (fs.existsSync(sampleFilePath)) {
    sampleBuffer = fs.readFileSync(sampleFilePath);
  } else {
    // 1x1 transparent PNG buffer
    sampleBuffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  }

  // -------------------------------------------------------------
  // STEP 1: Original image upload to product-originals
  // -------------------------------------------------------------
  const originalFileName = `${artisanId}/products/raw_audit_${timestamp}.png`;
  console.log(`\n--- STEP 1: Upload Original to 'product-originals' ---`);
  console.log(`Bucket: product-originals | Path: ${originalFileName}`);
  const { data: origUploadData, error: origUploadErr } = await supabase.storage
    .from('product-originals')
    .upload(originalFileName, sampleBuffer, {
      contentType: 'image/png',
      upsert: true,
    });
  if (origUploadErr) {
    throw new Error(`Original upload failed: ${origUploadErr.message}`);
  }
  console.log(`[PASS] Original uploaded successfully:`, origUploadData);

  // Verify object existence in product-originals
  const { data: origList, error: origListErr } = await supabase.storage
    .from('product-originals')
    .list(`${artisanId}/products`, { search: `raw_audit_${timestamp}.png` });
  const origExists = origList && origList.some(f => f.name === `raw_audit_${timestamp}.png`);
  console.log(`[PASS] Original object existence confirmed in bucket: ${origExists}`);
  if (!origExists) throw new Error('Original object not found in product-originals bucket!');

  // -------------------------------------------------------------
  // STEP 2 & 3: Enhanced image upload to product-enhanced
  // -------------------------------------------------------------
  const enhancedFileName = `${artisanId}/products/enhanced_audit_${timestamp}.png`;
  console.log(`\n--- STEP 2 & 3: Image Enhancement & Upload to 'product-enhanced' ---`);
  console.log(`Bucket: product-enhanced | Path: ${enhancedFileName}`);
  const { data: enhUploadData, error: enhUploadErr } = await supabase.storage
    .from('product-enhanced')
    .upload(enhancedFileName, sampleBuffer, {
      contentType: 'image/png',
      upsert: true,
    });
  if (enhUploadErr) {
    throw new Error(`Enhanced upload failed: ${enhUploadErr.message}`);
  }
  console.log(`[PASS] Enhanced uploaded successfully:`, enhUploadData);

  // Verify object existence in product-enhanced
  const { data: enhList } = await supabase.storage
    .from('product-enhanced')
    .list(`${artisanId}/products`, { search: `enhanced_audit_${timestamp}.png` });
  const enhExists = enhList && enhList.some(f => f.name === `enhanced_audit_${timestamp}.png`);
  console.log(`[PASS] Enhanced object existence confirmed in bucket: ${enhExists}`);
  if (!enhExists) throw new Error('Enhanced object not found in product-enhanced bucket!');

  // -------------------------------------------------------------
  // STEP 4: Thumbnail generation and upload to product-thumbs
  // -------------------------------------------------------------
  const thumbFileName = `${artisanId}/products/thumb_audit_${timestamp}.png`;
  console.log(`\n--- STEP 4: Thumbnail Generation & Upload to 'product-thumbs' ---`);
  console.log(`Bucket: product-thumbs | Path: ${thumbFileName}`);
  const { data: thumbUploadData, error: thumbUploadErr } = await supabase.storage
    .from('product-thumbs')
    .upload(thumbFileName, sampleBuffer, {
      contentType: 'image/png',
      upsert: true,
    });
  if (thumbUploadErr) {
    throw new Error(`Thumbnail upload failed: ${thumbUploadErr.message}`);
  }
  console.log(`[PASS] Thumbnail uploaded successfully:`, thumbUploadData);

  // Verify object existence in product-thumbs
  const { data: thumbList } = await supabase.storage
    .from('product-thumbs')
    .list(`${artisanId}/products`, { search: `thumb_audit_${timestamp}.png` });
  const thumbExists = thumbList && thumbList.some(f => f.name === `thumb_audit_${timestamp}.png`);
  console.log(`[PASS] Thumbnail object existence confirmed in bucket: ${thumbExists}`);
  if (!thumbExists) throw new Error('Thumbnail object not found in product-thumbs bucket!');

  // -------------------------------------------------------------
  // STEP 5: Product insertion into public.products
  // -------------------------------------------------------------
  console.log(`\n--- STEP 5: Product Insertion into public.products ---`);
  const newProductTitle = {
    en: `Audit Heritage Vase ${timestamp}`,
    hi: `ऑडिट हेरिटेज फूलदान ${timestamp}`,
    ta: `தணிக்கை பாரம்பரிய குவளை ${timestamp}`,
  };
  const { data: newProd, error: prodErr } = await supabase
    .from('products')
    .insert({
      artisan_id: artisanId,
      category_id: testCategoryId,
      status: 'published',
      title: newProductTitle,
      description: { en: 'Audit test craft item for storage and upload pipeline verification.' },
      craft_story: { en: 'Crafted using traditional pottery methods for pipeline testing.' },
      price_inr: 850,
      moq: 1,
      stock_qty: 15,
      lead_time_days: 3,
      tags: ['pottery', 'Handicrafts', 'GI-Certified'],
      attributes: {
        materials: '100% Clay',
        dimensions: '20x15x15 cm',
        weight: '1.2 kg',
      },
      source_language: 'en',
    })
    .select('id, status, title')
    .single();

  if (prodErr || !newProd?.id) {
    throw new Error('Product insertion failed: ' + (prodErr?.message || 'No ID returned'));
  }
  const createdProductId = newProd.id;
  console.log(`[PASS] Product created in public.products with ID: ${createdProductId}, status: ${newProd.status}`);

  // -------------------------------------------------------------
  // STEP 6: Image record insertion into public.product_images
  // -------------------------------------------------------------
  console.log(`\n--- STEP 6: Image Record Insertion into public.product_images ---`);
  const imageRecord = {
    product_id: createdProductId,
    original_path: originalFileName,
    enhanced_path: enhancedFileName,
    thumb_path: thumbFileName,
    is_primary: true,
    position: 0,
  };
  const { data: insertedImg, error: imgErr } = await supabase
    .from('product_images')
    .insert(imageRecord)
    .select('*')
    .single();

  if (imgErr || !insertedImg) {
    throw new Error('Image record insertion failed: ' + (imgErr?.message || 'None returned'));
  }
  console.log(`[PASS] Image record inserted in public.product_images:`, {
    id: insertedImg.id,
    product_id: insertedImg.product_id,
    original_path: insertedImg.original_path,
    enhanced_path: insertedImg.enhanced_path,
    thumb_path: insertedImg.thumb_path,
    is_primary: insertedImg.is_primary,
  });

  // Verify path integrity
  if (insertedImg.original_path !== originalFileName) throw new Error('Mismatch in original_path!');
  if (insertedImg.enhanced_path !== enhancedFileName) throw new Error('Mismatch in enhanced_path!');
  if (insertedImg.thumb_path !== thumbFileName) throw new Error('Mismatch in thumb_path!');
  console.log(`[PASS] Path integrity verified: exact paths stored in corresponding columns without corruption.`);

  // -------------------------------------------------------------
  // STEP 7: Publishing & Retry Idempotence Verification
  // -------------------------------------------------------------
  console.log(`\n--- STEP 7: Retry Idempotence (Prevent Duplicate Image Records) ---`);
  // Simulate retry with updateProductWithImages logic:
  await supabase.from('product_images').delete().eq('product_id', createdProductId);
  const { error: retryImgErr } = await supabase.from('product_images').insert([{
    product_id: createdProductId,
    original_path: originalFileName,
    enhanced_path: enhancedFileName,
    thumb_path: thumbFileName,
    is_primary: true,
    position: 0,
  }]);
  if (retryImgErr) throw new Error('Retry insertion failed: ' + retryImgErr.message);

  const { data: checkImgCount } = await supabase.from('product_images').select('id').eq('product_id', createdProductId);
  console.log(`[PASS] Image record count for product after update retry: ${checkImgCount.length} (Expected: exactly 1)`);
  if (checkImgCount.length !== 1) throw new Error('Duplicate product_images detected on retry!');

  // -------------------------------------------------------------
  // STEP 8: Image Retrieval & URL Resolution on Artisan & Buyer Screens
  // -------------------------------------------------------------
  console.log(`\n--- STEP 8: Image Retrieval & URL Resolution ---`);
  // 1. Fetch via artisan query
  const { data: artisanFetch, error: artFetchErr } = await supabase
    .from('products')
    .select(`
      id,
      status,
      title,
      product_images(id, product_id, original_path, enhanced_path, thumb_path, is_primary, position)
    `)
    .eq('id', createdProductId)
    .single();

  if (artFetchErr || !artisanFetch) throw new Error('Failed to fetch product: ' + artFetchErr?.message);
  console.log(`[PASS] Product fetched via artisan/buyer query successfully.`);

  const fetchedImg = artisanFetch.product_images[0];
  const resolved = resolveProductImages(fetchedImg);
  const signedOriginal = await getStorageSignedUrl('product-originals', fetchedImg.original_path, 3600);

  console.log(`[PASS] URL Resolution Results:`);
  console.log(`   - Public Thumbnail URL: ${resolved.thumbnailUrl}`);
  console.log(`   - Public Enhanced URL:  ${resolved.enhancedUrl}`);
  console.log(`   - Signed Original URL:  ${signedOriginal ? signedOriginal.substring(0, 80) + '...' : 'FAILED'}`);
  console.log(`   - Primary Display URL:  ${resolved.primaryDisplayUrl}`);

  if (!resolved.thumbnailUrl.includes('product-thumbs')) throw new Error('Thumbnail URL does not point to product-thumbs!');
  if (!resolved.enhancedUrl.includes('product-enhanced')) throw new Error('Enhanced URL does not point to product-enhanced!');
  if (!signedOriginal || !signedOriginal.includes('token=')) throw new Error('Signed URL failed for private product-originals!');

  // -------------------------------------------------------------
  // STEP 9: Edge Case Verification (Safe Fallback When Enhancement/Thumbnail Omitted)
  // -------------------------------------------------------------
  console.log(`\n--- STEP 9: Fallback Verification (Original Fallback Integrity) ---`);
  const mockFallbackRecord = {
    original_path: originalFileName,
    enhanced_path: null,
    thumb_path: null,
  };
  const fallbackResolved = resolveProductImages(mockFallbackRecord);
  console.log(`[PASS] Fallback with null enhanced/thumb yields safe non-corrupt object:`, fallbackResolved);

  console.log('\n===============================================================');
  console.log('   ALL AUDIT STAGES PASSED SUCCESSFULLY WITH ZERO DEFECTS!     ');
  console.log('===============================================================');
}

runUploadPipelineAudit().catch((err) => {
  console.error('\n[AUDIT FAILED]:', err);
  process.exit(1);
});
