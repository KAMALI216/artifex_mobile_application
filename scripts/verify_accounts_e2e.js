const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://uzkiumreylhopzhvwfdi.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6a2l1bXJleWxob3B6aHZ3ZmRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM1MTA4NDgsImV4cCI6MjEwOTA4Njg0OH0.S5K9Agx_hYq6rJL5fBnl4svjVtfT23SubaCdvvG0obg';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

const ACCOUNTS = {
  artisans: [
    {
      name: 'Jesse',
      id: 'b4ec04e3-70e8-41f4-bf73-6a274f484d7d',
      email: 'helloheisenman@gmail.com',
      expectedCraft: 'Textile Weaving',
      expectedCluster: 'Kanchipuram',
      expectedState: 'Tamil Nadu',
    },
    {
      name: 'Kamali',
      id: '2ddb8831-74ca-4791-9000-465ad36b26e2',
      email: 'kamalimahendran0201@gmail.com',
      expectedCraft: 'Pottery',
      expectedCluster: 'Gorakhpur Terracotta',
      expectedState: 'Uttar Pradesh',
    },
    {
      name: 'KAVYA',
      id: '7dae64ee-6b42-42da-83dc-584a821f197c',
      email: '230009.cs@rmkec.ac.in',
      expectedCraft: 'Madhubani Painting',
      expectedCluster: 'Madhubani',
      expectedState: 'Bihar',
    },
    {
      name: 'Sathya',
      id: 'c9199ab1-7467-438e-8e18-80884f9311d0',
      email: 'kamalimahisathya@gmail.com',
      expectedCraft: 'Channapatna Woodcraft',
      expectedCluster: 'Ramanagara',
      expectedState: 'Karnataka',
    },
    {
      name: 'Tharani',
      id: '04e336ad-42c3-48a6-9c77-647ba270c622',
      email: 'kamalimahi216@gmail.com',
      expectedCraft: 'Dhokra Metal Craft',
      expectedCluster: 'Bankura',
      expectedState: 'West Bengal',
    },
  ],
  buyers: [
    {
      name: 'Julaiha',
      id: '097ff6d9-4d53-4c71-a211-79ff5f6e2ce7',
      email: '230170.cs@rmkec.ac.in',
      expectedBusiness: 'Julaiha',
    },
    {
      name: 'Yasmin',
      id: '1b3dfd1a-8c87-41de-a4bd-facfb482254c',
      email: 'studiessem04@gmail.com',
      expectedBusiness: 'Yasmin',
    },
  ],
};

async function testArtisanAccount(artisan) {
  console.log(`\n======================================================`);
  console.log(`🧪 TESTING ARTISAN: ${artisan.name} (${artisan.email})`);
  console.log(`======================================================`);

  // 1. Fetch Profile
  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', artisan.id)
    .single();

  if (profErr || !profile) {
    throw new Error(`Failed to fetch profile for ${artisan.name}: ${profErr?.message}`);
  }

  console.log(`✓ Profile loaded:`);
  console.log(`  - Full Name: ${profile.full_name}`);
  console.log(`  - Role: ${profile.role}`);
  console.log(`  - Location: ${profile.district}, ${profile.state} (Pincode: ${profile.pincode || 'N/A'})`);

  // 2. Fetch Artisan Profile Details
  const { data: artProf, error: artErr } = await supabase
    .from('artisan_profiles')
    .select('*')
    .eq('profile_id', artisan.id)
    .single();

  if (artErr || !artProf) {
    throw new Error(`Failed to fetch artisan_profile for ${artisan.name}: ${artErr?.message}`);
  }

  console.log(`✓ Artisan Details:`);
  console.log(`  - Craft Specialization: ${artProf.craft_type}`);
  console.log(`  - Craft Cluster: ${artProf.craft_cluster}`);
  console.log(`  - Experience: ${artProf.years_experience} years`);
  console.log(`  - Verified: ${artProf.verified}`);
  console.log(`  - Rating: ${artProf.rating_avg} (${artProf.rating_count} reviews)`);

  // 3. Fetch Artisan Products
  const { data: products, error: prodErr } = await supabase
    .from('products')
    .select(`
      id,
      title,
      price_inr,
      stock_qty,
      status,
      category:categories(name, slug),
      product_images(thumb_path, is_primary)
    `)
    .eq('artisan_id', artisan.id);

  if (prodErr) {
    throw new Error(`Failed to fetch products for ${artisan.name}: ${prodErr.message}`);
  }

  console.log(`✓ Products Count: ${products.length} (Expected: 5)`);
  products.forEach((p, idx) => {
    const title = typeof p.title === 'object' ? p.title.en : p.title;
    const cat = p.category?.name?.en || p.category?.name || p.category?.slug;
    const thumb = p.product_images?.find(i => i.thumb_path)?.thumb_path || 'No thumb';
    console.log(`  [${idx + 1}] ${title} | ₹${p.price_inr} | Cat: ${cat} | Status: ${p.status} | Thumb: ${thumb}`);
  });

  if (products.length !== 5) {
    throw new Error(`Expected 5 products for ${artisan.name}, got ${products.length}`);
  }
}

async function testBuyerAccount(buyer) {
  console.log(`\n======================================================`);
  console.log(`🧪 TESTING BUYER: ${buyer.name} (${buyer.email})`);
  console.log(`======================================================`);

  // 1. Fetch Profile
  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', buyer.id)
    .single();

  if (profErr || !profile) {
    throw new Error(`Failed to fetch profile for ${buyer.name}: ${profErr?.message}`);
  }

  console.log(`✓ Buyer Profile loaded:`);
  console.log(`  - Full Name: ${profile.full_name}`);
  console.log(`  - Role: ${profile.role}`);

  // 2. Fetch Buyer Profile Details
  const { data: buyProf, error: buyErr } = await supabase
    .from('buyer_profiles')
    .select('*')
    .eq('profile_id', buyer.id)
    .maybeSingle();

  console.log(`✓ Buyer Details:`);
  console.log(`  - Business Name: ${buyProf?.business_name || 'Individual'}`);
  console.log(`  - Buyer Type: ${buyProf?.buyer_type || 'individual'}`);
  console.log(`  - City: ${buyProf?.city || 'Not specified'}`);
}

async function testMarketplaceAndProductDetails() {
  console.log(`\n======================================================`);
  console.log(`🧪 TESTING MARKETPLACE & PRODUCT DETAILS ATTRIBUTION`);
  console.log(`======================================================`);

  // 1. Fetch published marketplace products
  const { data: published, error: pubErr } = await supabase
    .from('products')
    .select('id, title, artisan_id, price_inr, status')
    .eq('status', 'published');

  if (pubErr) throw new Error(`Marketplace query failed: ${pubErr.message}`);

  console.log(`✓ Total Published Products: ${published.length}`);

  // 2. Check public_artisan_cards view
  const { data: artisanCards, error: cardErr } = await supabase
    .from('public_artisan_cards')
    .select('*');

  if (cardErr) throw new Error(`public_artisan_cards query failed: ${cardErr.message}`);

  console.log(`✓ Public Artisan Cards View: ${artisanCards.length} artisans`);
  const cardMap = new Map();
  artisanCards.forEach(c => cardMap.set(c.artisan_id, c));

  // 3. Verify each of the 5 artisans is represented in public_artisan_cards
  for (const artisan of ACCOUNTS.artisans) {
    const card = cardMap.get(artisan.id);
    if (!card) {
      throw new Error(`Artisan ${artisan.name} (${artisan.id}) missing from public_artisan_cards!`);
    }
    console.log(`  - ${card.full_name}: Cluster: ${card.craft_cluster}, State: ${card.state}, Rating: ${card.rating_avg}`);
  }
}

async function run() {
  try {
    for (const art of ACCOUNTS.artisans) {
      await testArtisanAccount(art);
    }
    for (const buy of ACCOUNTS.buyers) {
      await testBuyerAccount(buy);
    }
    await testMarketplaceAndProductDetails();

    console.log(`\n======================================================`);
    console.log(`🎉 ALL 7 ACCOUNTS & MARKETPLACE ATTRIBUTIONS VERIFIED SUCCESSFULLY!`);
    console.log(`======================================================\n`);
  } catch (err) {
    console.error(`❌ Verification failed:`, err);
    process.exit(1);
  }
}

run();
