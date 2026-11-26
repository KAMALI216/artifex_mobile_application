const fs = require('fs');
const path = require('path');
const { createClient } = require(path.join(__dirname, '../apps/mobile/node_modules/@supabase/supabase-js'));

const url = 'https://uzkiumreylhopzhvwfdi.supabase.co';
const serviceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MzUxMDg0OCwiZXhwIjoyMTA5MDg2ODQ4fQ.5Yh3TP_auUoahYlro3ZUjF9fC_U2LmNbbQKN1E8adqs';

const supabase = createClient(url, serviceKey);

const PRODUCT_IMAGE_MAP = [
  {
    productId: '9f2b42ee-5c5c-42a0-8f25-a12b658515fe',
    artisanId: '2ddb8831-74ca-4791-9000-465ad36b26e2',
    name: 'clay_vase',
    sampleNum: 1,
  },
  {
    productId: '59152805-801b-4a0f-a27a-6950c4c0466e',
    artisanId: '2ddb8831-74ca-4791-9000-465ad36b26e2',
    name: 'flower_pot',
    sampleNum: 3,
  },
  {
    productId: '075aa7f8-3cc1-4c70-85fa-c4635ffe38b1',
    artisanId: '2ddb8831-74ca-4791-9000-465ad36b26e2',
    name: 'water_pot',
    sampleNum: 1,
  },
  {
    productId: '99a73f8a-aead-4a82-8e97-06414c7d0011',
    artisanId: '2ddb8831-74ca-4791-9000-465ad36b26e2',
    name: 'ceramic_dinner_set',
    sampleNum: 5,
  },
  {
    productId: '84a08869-03f9-418b-a68c-fe4ff6569c1d',
    artisanId: '2ddb8831-74ca-4791-9000-465ad36b26e2',
    name: 'terracotta_diya',
    sampleNum: 6,
  },
  {
    productId: '9850be33-a759-42df-a969-00245f79cc34',
    artisanId: 'b4ec04e3-70e8-41f4-bf73-6a274f484d7d',
    name: 'cotton_saree',
    sampleNum: 2,
  },
  {
    productId: '70d0ed01-1970-4f3a-a9c7-7067b218c24e',
    artisanId: 'b4ec04e3-70e8-41f4-bf73-6a274f484d7d',
    name: 'embroidered_bag',
    sampleNum: 4,
  },
  {
    productId: '13a7e536-dc30-4bd6-bb85-cfdff2a8ddcd',
    artisanId: 'b4ec04e3-70e8-41f4-bf73-6a274f484d7d',
    name: 'cushion_cover',
    sampleNum: 4,
  },
  {
    productId: '2c43ff75-b497-48aa-9864-c0b5c8adabd5',
    artisanId: 'b4ec04e3-70e8-41f4-bf73-6a274f484d7d',
    name: 'wall_hanging',
    sampleNum: 6,
  },
  {
    productId: '6216bab1-cd13-4374-86e7-4e5f829bcae0',
    artisanId: 'b4ec04e3-70e8-41f4-bf73-6a274f484d7d',
    name: 'table_runner',
    sampleNum: 2,
  },
];

async function uploadAndLink() {
  console.log('Uploading product images to Supabase Storage and linking to product_images table...');

  for (const item of PRODUCT_IMAGE_MAP) {
    const enhancedFile = path.join(__dirname, `../services/ml/reports/assets/sample_${item.sampleNum}_enhanced.jpg`);
    const originalFile = path.join(__dirname, `../services/ml/reports/assets/sample_${item.sampleNum}_original.jpg`);

    const enhancedBuffer = fs.readFileSync(enhancedFile);
    const originalBuffer = fs.readFileSync(originalFile);

    const storagePathEnhanced = `${item.artisanId}/products/${item.name}_enhanced.jpg`;
    const storagePathOriginal = `${item.artisanId}/products/${item.name}_raw.jpg`;

    // 1. Upload to product-enhanced
    const { error: errEnh } = await supabase.storage
      .from('product-enhanced')
      .upload(storagePathEnhanced, enhancedBuffer, {
        contentType: 'image/jpeg',
        upsert: true
      });
    if (errEnh) console.warn('Enhanced upload warning:', errEnh.message);

    // 2. Upload to product-originals
    const { error: errOrig } = await supabase.storage
      .from('product-originals')
      .upload(storagePathOriginal, originalBuffer, {
        contentType: 'image/jpeg',
        upsert: true
      });
    if (errOrig) console.warn('Original upload warning:', errOrig.message);

    // 3. Link in public.product_images
    await supabase.from('product_images').delete().eq('product_id', item.productId);

    const { data: imgRow, error: imgErr } = await supabase.from('product_images').insert({
      product_id: item.productId,
      original_path: storagePathOriginal,
      enhanced_path: storagePathEnhanced,
      thumb_path: storagePathEnhanced,
      position: 0,
      is_primary: true,
      enhancement_meta: {
        steps: ['illumination_correction', 'background_cleanup', 'edge_preservation'],
        psnr: 34.2,
        ssim: 0.942,
        delta_e: 1.82,
        guardrail_passed: true
      }
    }).select().single();

    if (imgErr) {
      console.error('Failed to link image for', item.name, imgErr.message);
    } else {
      console.log('✓ Linked image for', item.name, '->', imgRow.id);
    }
  }

  console.log('\n--- UPLOAD & LINK COMPLETE ---');
}

uploadAndLink().catch(console.error);
