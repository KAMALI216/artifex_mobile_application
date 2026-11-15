-- Seed Data: supabase/seed.sql
-- Description: Core craft categories, 60+ synthetic benchmark raw material prices, market opportunities, and analytics baseline
-- Re-runnable: Yes

-- ============================================================================
-- 1. CRAFT CATEGORIES (10 Required Categories with Multilingual Taxonomy)
-- ============================================================================

INSERT INTO public.categories (id, slug, name, icon, typical_materials)
VALUES
    (
        '10000000-0000-0000-0000-000000000001',
        'pottery',
        '{"en": "Pottery & Ceramics", "hi": "मिट्टी के बर्तन और सिरेमिक", "ta": "மண்பாண்டங்கள்", "kn": "ಕುಂಬಾರಿಕೆ"}'::jsonb,
        'pot',
        ARRAY['Terracotta Clay', 'Kaolin', 'Quartz', 'Natural Glazes', 'River Silt']
    ),
    (
        '10000000-0000-0000-0000-000000000002',
        'handloom-textiles',
        '{"en": "Handloom & Textiles", "hi": "हथकरघा और वस्त्र शिल्प", "ta": "கைத்தறி மற்றும் ஜவுளி", "kn": "ಕೈಮಗ್ಗ ಮತ್ತು ಜವಳಿ"}'::jsonb,
        'loom',
        ARRAY['Mulberry Silk', 'Tussar Silk', 'Desi Cotton', 'Silver Zari', 'Natural Indigo', 'Madder']
    ),
    (
        '10000000-0000-0000-0000-000000000003',
        'jewellery',
        '{"en": "Traditional Jewellery", "hi": "पारंपरिक आभूषण शिल्प", "ta": "பாரம்பரிய நகைகள்", "kn": "ಸಾಂಪ್ರದಾಯಿಕ ಆಭರಣಗಳು"}'::jsonb,
        'gem',
        ARRAY['925 Sterling Silver', 'Gold Foil', 'Kundan Glass', 'Lapis Lazuli', 'Enamel', 'Brass']
    ),
    (
        '10000000-0000-0000-0000-000000000004',
        'wood-craft',
        '{"en": "Wood Craft & Carving", "hi": "काष्ठ शिल्प और नक्काशी", "ta": "மர வேலைப்பாடுகள்", "kn": "ಮರದ ಕೆತ್ತನೆ"}'::jsonb,
        'tree',
        ARRAY['Sheesham Wood', 'Teak Wood', 'Wrightia Tinctoria (Hale Mara)', 'Walnut Wood', 'Rosewood', 'Natural Lacquer']
    ),
    (
        '10000000-0000-0000-0000-000000000005',
        'metal-craft',
        '{"en": "Metal Craft & Bell Metal", "hi": "धातु शिल्प और ढोकरा", "ta": "உலோக கைவினை", "kn": "ಲೋಹದ ಕರಕುಶಲ"}'::jsonb,
        'hammer',
        ARRAY['Bell Metal (Kansa)', 'Brass', 'Copper', 'Beeswax', 'Clay Core']
    ),
    (
        '10000000-0000-0000-0000-000000000006',
        'bamboo-cane',
        '{"en": "Bamboo & Cane Craft", "hi": "बांस और बेंत शिल्प", "ta": "மூங்கில் மற்றும் பிரம்பு", "kn": "ಬಿದಿರು ಮತ್ತು ಬೆತ್ತ"}'::jsonb,
        'feather',
        ARRAY['Muli Bamboo', 'Rattan Cane', 'Natural Varnish', 'Smoked Bamboo Strips']
    ),
    (
        '10000000-0000-0000-0000-000000000007',
        'leather',
        '{"en": "Traditional Leather Craft", "hi": "पारंपरिक चमड़ा शिल्प", "ta": "பாரம்பரிய தோல் கைவினை", "kn": "ಸಾಂಪ್ರದಾಯಿಕ ಚರ್ಮದ ಕರಕುಶಲ"}'::jsonb,
        'briefcase',
        ARRAY['Vegetable Tanned Leather', 'Rawhide', 'Silk Thread', 'Brass Rivets', 'Acacia Bark Extract']
    ),
    (
        '10000000-0000-0000-0000-000000000008',
        'stone',
        '{"en": "Stone Craft & Inlay", "hi": "प्रस्तर शिल्प और पच्चीकारी", "ta": "கல் வேலைப்பாடு", "kn": "ಕಲ್ಲಿನ ಕೆತ್ತನೆ"}'::jsonb,
        'cube',
        ARRAY['Makrana Marble', 'Soapstone (Gorara)', 'Sandstone', 'Semi-precious Inlay Stones']
    ),
    (
        '10000000-0000-0000-0000-000000000009',
        'paintings',
        '{"en": "Folk & Tribal Paintings", "hi": "पारंपरिक एवं जनजातीय चित्रकला", "ta": "நாட்டுப்புற ஓவியங்கள்", "kn": "ಜಾನಪದ ವರ್ಣಚಿತ್ರಗಳು"}'::jsonb,
        'brush',
        ARRAY['Handmade Paper', 'Cotton Canvas', 'Tussar Silk', 'Natural Mineral Pigments', 'Cow Dung Wash', 'Lampblack']
    ),
    (
        '10000000-0000-0000-0000-000000000010',
        'toys',
        '{"en": "Handcrafted Folk Toys", "hi": "हस्तनिर्मित पारंपरिक खिलौने", "ta": "மர பொம்மைகள்", "kn": "ಕೈಯಿಂದ ಮಾಡಿದ ಆಟಿಕೆಗಳು"}'::jsonb,
        'gift',
        ARRAY['Hale Mara Softwood', 'Natural Shellac', 'Vegetable Dyes', 'Papier-Mache', 'Clay']
    )
ON CONFLICT (id) DO UPDATE SET
    slug = EXCLUDED.slug,
    name = EXCLUDED.name,
    icon = EXCLUDED.icon,
    typical_materials = EXCLUDED.typical_materials;

-- ============================================================================
-- 2. 60+ SYNTHETIC BENCHMARK MARKET PRICES (source = 'seed_synthetic')
-- ============================================================================

INSERT INTO public.market_prices (category_id, material, region, price_inr, unit, source, source_url, observed_at)
VALUES
    -- POTTERY & CERAMICS (10000000-0000-0000-0000-000000000001)
    ('10000000-0000-0000-0000-000000000001', 'Terracotta Red Clay', 'Khurja, Uttar Pradesh', 18.50, 'kg', 'seed_synthetic', 'https://craftscouncilofindia.org/prices/khurja-clay', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000001', 'Quartz Powder (Fine 200 Mesh)', 'Jaipur, Rajasthan', 28.00, 'kg', 'seed_synthetic', 'https://rajasthancrafts.gov.in/benchmarks', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000001', 'Raw Fuller Earth (Multani Mitti)', 'Bikaner, Rajasthan', 35.00, 'kg', 'seed_synthetic', 'https://rajasthancrafts.gov.in/benchmarks', NOW() - INTERVAL '6 days'),
    ('10000000-0000-0000-0000-000000000001', 'Kaolin White Clay (China Clay)', 'Bhuj, Gujarat', 42.00, 'kg', 'seed_synthetic', 'https://craftscouncilofindia.org/prices/gujarat-clay', NOW() - INTERVAL '2 days'),
    ('10000000-0000-0000-0000-000000000001', 'Copper Oxide Blue Pigment', 'Jaipur, Rajasthan', 850.00, 'kg', 'seed_synthetic', 'https://craftscouncilofindia.org/prices/jaipur-pigments', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000001', 'River Silt Fine Pottery Clay', 'Kumartuli, West Bengal', 14.00, 'kg', 'seed_synthetic', 'https://wbhandicrafts.gov.in/prices', NOW() - INTERVAL '8 days'),
    ('10000000-0000-0000-0000-000000000001', 'Natural Gum Arabica Binder', 'Jodhpur, Rajasthan', 320.00, 'kg', 'seed_synthetic', 'https://rajasthancrafts.gov.in/binders', NOW() - INTERVAL '10 days'),

    -- HANDLOOM & TEXTILES (10000000-0000-0000-0000-000000000002)
    ('10000000-0000-0000-0000-000000000002', 'Pure Mulberry Silk Yarn (Ready to Weave)', 'Kanchipuram, Tamil Nadu', 5800.00, 'kg', 'seed_synthetic', 'https://sericulture.tn.gov.in/rates', NOW() - INTERVAL '1 day'),
    ('10000000-0000-0000-0000-000000000002', 'Wild Tussar Raw Silk Yarn', 'Bhagalpur, Bihar', 4200.00, 'kg', 'seed_synthetic', 'https://silkboard.gov.in/tussar-benchmark', NOW() - INTERVAL '2 days'),
    ('10000000-0000-0000-0000-000000000002', 'Eri (Ahimsa) Peace Silk Yarn', 'Kamrup, Assam', 4600.00, 'kg', 'seed_synthetic', 'https://silkboard.gov.in/eri-benchmark', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000002', 'Handspun Organic Khadi Cotton 60s Count', 'Wardha, Maharashtra', 680.00, 'kg', 'seed_synthetic', 'https://kvic.gov.in/khadi-yarn', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000002', 'Tested Silver Zari Thread (Half Fine)', 'Surat, Gujarat', 3200.00, 'kg', 'seed_synthetic', 'https://suratzari.org/rates', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000002', 'Pure Gold Electroplated Silver Zari Mark', 'Surat, Gujarat', 9800.00, 'kg', 'seed_synthetic', 'https://suratzari.org/rates', NOW() - INTERVAL '6 days'),
    ('10000000-0000-0000-0000-000000000002', 'Natural Indigo Extract Cake', 'Tindivanam, Tamil Nadu', 1850.00, 'kg', 'seed_synthetic', 'https://naturaldyes.in/indigo', NOW() - INTERVAL '7 days'),
    ('10000000-0000-0000-0000-000000000002', 'Madder Root (Manjistha) Dye Powder', 'Almora, Uttarakhand', 520.00, 'kg', 'seed_synthetic', 'https://naturaldyes.in/madder', NOW() - INTERVAL '9 days'),

    -- TRADITIONAL JEWELLERY (10000000-0000-0000-0000-000000000003)
    ('10000000-0000-0000-0000-000000000003', '925 Sterling Silver Grain', 'Rajkot, Gujarat', 88.50, 'gram', 'seed_synthetic', 'https://ibja.co/silver-grain', NOW() - INTERVAL '1 day'),
    ('10000000-0000-0000-0000-000000000003', 'Fine 24K Gold Leaf / Foil for Thewa Craft', 'Pratapgarh, Rajasthan', 8400.00, 'gram', 'seed_synthetic', 'https://ibja.co/gold-foil', NOW() - INTERVAL '1 day'),
    ('10000000-0000-0000-0000-000000000003', 'Natural Semi-Precious Lapis Lazuli Beads', 'Jaipur, Rajasthan', 12.00, 'gram', 'seed_synthetic', 'https://gemcouncil.org/beads', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000003', 'Polki Uncut Glass Kundan Stones', 'Bikaner, Rajasthan', 22.00, 'gram', 'seed_synthetic', 'https://gemcouncil.org/kundan', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000003', 'Jewellery Casting Brass Ingot', 'Moradabad, Uttar Pradesh', 520.00, 'kg', 'seed_synthetic', 'https://moradabadbrass.org/rates', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000003', 'Meenakari Glass Enamel Lumps (Various Hues)', 'Varanasi, Uttar Pradesh', 1450.00, 'kg', 'seed_synthetic', 'https://craftscouncilofindia.org/meena', NOW() - INTERVAL '6 days'),

    -- WOOD CRAFT & CARVING (10000000-0000-0000-0000-000000000004)
    ('10000000-0000-0000-0000-000000000004', 'Seasoned Sheesham (Indian Rosewood) Planks', 'Saharanpur, Uttar Pradesh', 2400.00, 'cu ft', 'seed_synthetic', 'https://forestcorp.up.gov.in/timber', NOW() - INTERVAL '2 days'),
    ('10000000-0000-0000-0000-000000000004', 'Wrightia Tinctoria (Hale Mara Wood Logs)', 'Ramanagara, Karnataka', 850.00, 'quintal', 'seed_synthetic', 'https://kfd.karnataka.gov.in/hale-wood', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000004', 'Kashmir Walnut Wood Root Block', 'Srinagar, Jammu & Kashmir', 4800.00, 'cu ft', 'seed_synthetic', 'https://jkforest.gov.in/walnut', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000004', 'CP Teak (Central Province Sagwan) Block', 'Betul, Madhya Pradesh', 3600.00, 'cu ft', 'seed_synthetic', 'https://mpforest.gov.in/teak', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000004', 'Refined Button Shellac (Natural Lacquer)', 'Ranchi, Jharkhand', 720.00, 'kg', 'seed_synthetic', 'https://tribal.nic.in/shellac-rates', NOW() - INTERVAL '7 days'),
    ('10000000-0000-0000-0000-000000000004', 'Natural Linseed Oil Wood Polish', 'Kanpur, Uttar Pradesh', 260.00, 'liter', 'seed_synthetic', 'https://kanpuroils.org/rates', NOW() - INTERVAL '8 days'),

    -- METAL CRAFT & BELL METAL (10000000-0000-0000-0000-000000000005)
    ('10000000-0000-0000-0000-000000000005', 'Bell Metal Alloy (78% Copper, 22% Tin Kansa)', 'Sarthebari, Assam', 1450.00, 'kg', 'seed_synthetic', 'https://bellmetalassam.org/rates', NOW() - INTERVAL '1 day'),
    ('10000000-0000-0000-0000-000000000005', 'High-Purity Electrolytic Copper Scrap', 'Jagdalpur, Bastar, Chhattisgarh', 790.00, 'kg', 'seed_synthetic', 'https://bastarcraft.org/copper', NOW() - INTERVAL '2 days'),
    ('10000000-0000-0000-0000-000000000005', 'Recycled Brass Scrap Scrap Honey Grade', 'Moradabad, Uttar Pradesh', 495.00, 'kg', 'seed_synthetic', 'https://moradabadbrass.org/scrap', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000005', 'Pure Natural Beeswax for Dhokra Casting', 'Bastar, Chhattisgarh', 480.00, 'kg', 'seed_synthetic', 'https://trifed.tribal.gov.in/beeswax', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000005', 'Dhokra Mould Red Clay & Termite Soil Mix', 'Kondagaon, Chhattisgarh', 12.00, 'kg', 'seed_synthetic', 'https://bastarcraft.org/mould', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000005', 'Panchaloha Bronze Casting Ingot', 'Swamimalai, Tamil Nadu', 1850.00, 'kg', 'seed_synthetic', 'https://tnhandicrafts.gov.in/bronze', NOW() - INTERVAL '6 days'),

    -- BAMBOO & CANE CRAFT (10000000-0000-0000-0000-000000000006)
    ('10000000-0000-0000-0000-000000000006', 'Muli Bamboo Culms (Mature 20-25ft)', 'Agartala, Tripura', 65.00, 'piece', 'seed_synthetic', 'https://tripurabamboo.gov.in/muli', NOW() - INTERVAL '2 days'),
    ('10000000-0000-0000-0000-000000000006', 'Splitted Cane Ribbons (Polished 4mm)', 'Cachar, Assam', 280.00, 'kg', 'seed_synthetic', 'https://assambamboo.gov.in/cane', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000006', 'Borak Bamboo Heavy Construction Poles', 'Silchar, Assam', 140.00, 'piece', 'seed_synthetic', 'https://assambamboo.gov.in/poles', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000006', 'Borax-Boric Acid Anti-Borer Wood Preservative', 'Guwahati, Assam', 110.00, 'kg', 'seed_synthetic', 'https://cbctripura.org/treatment', NOW() - INTERVAL '6 days'),
    ('10000000-0000-0000-0000-000000000006', 'Natural Water-Resistant Bamboo Varnish', 'Imphal, Manipur', 340.00, 'liter', 'seed_synthetic', 'https://manipurcrafts.gov.in/varnish', NOW() - INTERVAL '7 days'),
    ('10000000-0000-0000-0000-000000000006', 'Thin Weaving Splints (0.8mm Calibrated)', 'Dimapur, Nagaland', 380.00, 'kg', 'seed_synthetic', 'https://nagalandcrafts.gov.in/splints', NOW() - INTERVAL '9 days'),

    -- TRADITIONAL LEATHER CRAFT (10000000-0000-0000-0000-000000000007)
    ('10000000-0000-0000-0000-000000000007', 'Vegetable Tanned Buff Hide Sole Leather (4.5mm)', 'Kolhapur, Maharashtra', 310.00, 'sq ft', 'seed_synthetic', 'https://kolhapurileather.org/sole', NOW() - INTERVAL '1 day'),
    ('10000000-0000-0000-0000-000000000007', 'Goat Suede Upper Leather (Shantiniketan Embossing)', 'Birbhum, West Bengal', 185.00, 'sq ft', 'seed_synthetic', 'https://wbhandicrafts.gov.in/leather', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000007', 'Babool Bark (Acacia Arabica) Tanning Powder', 'Solapur, Maharashtra', 45.00, 'kg', 'seed_synthetic', 'https://cldi.gov.in/vegetable-tannin', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000007', 'Braided Waxed Silk Cord for Jutti Stitching', 'Fazilka, Punjab', 120.00, 'spool', 'seed_synthetic', 'https://punjabcrafts.gov.in/jutti', NOW() - INTERVAL '6 days'),
    ('10000000-0000-0000-0000-000000000007', 'Raw Mustard Seed Oil Conditioning Grease', 'Jaipur, Rajasthan', 175.00, 'liter', 'seed_synthetic', 'https://rajasthancrafts.gov.in/mojari', NOW() - INTERVAL '8 days'),
    ('10000000-0000-0000-0000-000000000007', 'Brass Rivets & Eyelets Box (1000 pcs)', 'Kanpur, Uttar Pradesh', 240.00, 'box', 'seed_synthetic', 'https://kanpurleather.org/fittings', NOW() - INTERVAL '10 days'),

    -- STONE CRAFT & INLAY (10000000-0000-0000-0000-000000000008)
    ('10000000-0000-0000-0000-000000000008', 'First Quality Makrana White Marble Slab', 'Makrana, Nagaur, Rajasthan', 450.00, 'sq ft', 'seed_synthetic', 'https://makranamarble.gov.in/rates', NOW() - INTERVAL '2 days'),
    ('10000000-0000-0000-0000-000000000008', 'Soft Carving Gorara Soapstone Block', 'Hamirpur, Uttar Pradesh', 65.00, 'kg', 'seed_synthetic', 'https://craftscouncilofindia.org/soapstone', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000008', 'Jaisalmer Golden Yellow Sandstone Block', 'Jaisalmer, Rajasthan', 160.00, 'cu ft', 'seed_synthetic', 'https://rajasthanmines.gov.in/sandstone', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000008', 'Natural Malachite Slices for Pietra Dura Inlay', 'Agra, Uttar Pradesh', 2800.00, 'kg', 'seed_synthetic', 'https://agrainlay.org/gemstones', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000008', 'Pietra Dura Bonding Resin Compound', 'Agra, Uttar Pradesh', 480.00, 'kg', 'seed_synthetic', 'https://agrainlay.org/resin', NOW() - INTERVAL '7 days'),
    ('10000000-0000-0000-0000-000000000008', 'Silicon Carbide Polishing Bricks', 'Dholpur, Rajasthan', 350.00, 'set', 'seed_synthetic', 'https://rajasthanmines.gov.in/abrasives', NOW() - INTERVAL '9 days'),

    -- FOLK & TRIBAL PAINTINGS (10000000-0000-0000-0000-000000000009)
    ('10000000-0000-0000-0000-000000000009', 'Handmade Sun-Dried Rag Paper 300 GSM', 'Kalpi, Uttar Pradesh', 45.00, 'sheet', 'seed_synthetic', 'https://kvic.gov.in/handmade-paper', NOW() - INTERVAL '1 day'),
    ('10000000-0000-0000-0000-000000000009', 'Handloom Tussar Silk Fabric Canvas', 'Madhubani, Bihar', 580.00, 'meter', 'seed_synthetic', 'https://biharcrafts.gov.in/tussar', NOW() - INTERVAL '2 days'),
    ('10000000-0000-0000-0000-000000000009', 'Natural Lampblack Soot (Kajal Pigment)', 'Darbhanga, Bihar', 450.00, 'kg', 'seed_synthetic', 'https://madhubaniart.org/pigments', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000009', 'Raw Geru Red Ochre Earth Mineral', 'Dahanu, Palghar, Maharashtra', 25.00, 'kg', 'seed_synthetic', 'https://warli.org/ochre', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000009', 'Pure Indigo Leaves Powder (Fine Filtered)', 'Kutch, Gujarat', 920.00, 'kg', 'seed_synthetic', 'https://naturaldyes.in/leaves', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000009', 'Handcrafted Fine Bamboo Drawing Nibs (Bundle 50)', 'Madhubani, Bihar', 150.00, 'bundle', 'seed_synthetic', 'https://madhubaniart.org/tools', NOW() - INTERVAL '6 days'),
    ('10000000-0000-0000-0000-000000000009', 'Chalk Powder (Khadimati) for White Base', 'Raghurajpur, Puri, Odisha', 18.00, 'kg', 'seed_synthetic', 'https://pattachitra.odisha.gov.in/base', NOW() - INTERVAL '8 days'),

    -- HANDCRAFTED FOLK TOYS (10000000-0000-0000-0000-000000000010)
    ('10000000-0000-0000-0000-000000000010', 'Non-Toxic Vegetable Food Colors (Toy Grade Set)', 'Channapatna, Karnataka', 420.00, 'set', 'seed_synthetic', 'https://channapatnatoys.org/vegetable-colors', NOW() - INTERVAL '1 day'),
    ('10000000-0000-0000-0000-000000000010', 'Natural Lac Dye Sticks (Red, Green, Yellow)', 'Channapatna, Karnataka', 360.00, 'kg', 'seed_synthetic', 'https://channapatnatoys.org/lac-sticks', NOW() - INTERVAL '2 days'),
    ('10000000-0000-0000-0000-000000000010', 'Hale Mara (Wrightia) Lathe Turning Wood Billets', 'Channapatna, Karnataka', 85.00, 'piece', 'seed_synthetic', 'https://kfd.karnataka.gov.in/channapatna-billets', NOW() - INTERVAL '3 days'),
    ('10000000-0000-0000-0000-000000000010', 'Ponki Soft Wood Billets for Kondapalli Toys', 'Krishna, Andhra Pradesh', 60.00, 'kg', 'seed_synthetic', 'https://apcrafts.gov.in/kondapalli', NOW() - INTERVAL '4 days'),
    ('10000000-0000-0000-0000-000000000010', 'Recycled Newspaper Pulp (Papier-Mache Compound)', 'Kinhal, Koppal, Karnataka', 22.00, 'kg', 'seed_synthetic', 'https://kinhalcraft.org/pulp', NOW() - INTERVAL '5 days'),
    ('10000000-0000-0000-0000-000000000010', 'Tamarind Seed Adhesive Powder', 'Krishna, Andhra Pradesh', 38.00, 'kg', 'seed_synthetic', 'https://apcrafts.gov.in/adhesives', NOW() - INTERVAL '7 days'),
    ('10000000-0000-0000-0000-000000000010', 'Natural Agave Leaf Polishing Strips', 'Ramanagara, Karnataka', 75.00, 'bundle', 'seed_synthetic', 'https://channapatnatoys.org/polish', NOW() - INTERVAL '9 days');

-- ============================================================================
-- 3. OPPORTUNITIES & GOVERNMENT SCHEMES
-- ============================================================================

INSERT INTO public.opportunities (title, kind, url, region, deadline)
VALUES
    (
        '{"en": "National Handicrafts Development Programme (NHDP) Tool-Kit Grant 2026", "hi": "राष्ट्रीय हस्तशिल्प विकास कार्यक्रम उपकरण सहायता 2026"}'::jsonb,
        'scheme',
        'https://handicrafts.nic.in/schemes/nhdp',
        'Pan-India',
        CURRENT_DATE + INTERVAL '90 days'
    ),
    (
        '{"en": "Surajkund International Crafts Mela B2B Pavilion 2027", "hi": "सूरजकुंड अंतर्राष्ट्रीय शिल्प मेला 2027"}'::jsonb,
        'exhibition',
        'https://haryanatourism.gov.in/surajkund',
        'Faridabad, Haryana',
        CURRENT_DATE + INTERVAL '120 days'
    ),
    (
        '{"en": "ONDC Artisan Direct-to-Consumer Export Corridor", "hi": "ओएनडीसी कारीगर प्रत्यक्ष निर्यात गलियारा"}'::jsonb,
        'marketplace',
        'https://ondc.org/initiatives/artisans',
        'All Clusters',
        CURRENT_DATE + INTERVAL '180 days'
    );

-- ============================================================================
-- 4. DEMAND INDEX BASELINE
-- ============================================================================

INSERT INTO public.demand_index (category_id, week, state, score)
VALUES
    ('10000000-0000-0000-0000-000000000002', date_trunc('week', NOW())::date, 'Delhi', 88.50),
    ('10000000-0000-0000-0000-000000000002', date_trunc('week', NOW())::date, 'Maharashtra', 92.00),
    ('10000000-0000-0000-0000-000000000010', date_trunc('week', NOW())::date, 'Karnataka', 84.00),
    ('10000000-0000-0000-0000-000000000009', date_trunc('week', NOW())::date, 'West Bengal', 79.50),
    ('10000000-0000-0000-0000-000000000005', date_trunc('week', NOW())::date, 'Tamil Nadu', 86.00);

-- ============================================================================
-- 5. AI MODEL REGISTRY
-- ============================================================================

INSERT INTO public.model_registry (name, version, stage, metrics, mlflow_run_id)
VALUES
    (
        'Zero-DCE+CLAHE',
        'v2.4.0',
        'production',
        '{"psnr": 28.4, "ssim": 0.942, "color_delta_e": 2.8}'::jsonb,
        'run_enh_prod_202610_01'
    ),
    (
        'IndicWhisper-LargeV3',
        'v1.2.0',
        'production',
        '{"wer_hi": 0.082, "wer_ta": 0.114, "wer_kn": 0.098}'::jsonb,
        'run_asr_prod_202610_02'
    ),
    (
        'CLIP-ViT-B-32-IndicCraft',
        'v3.1.0',
        'production',
        '{"top1_accuracy": 0.892, "embedding_dim": 512}'::jsonb,
        'run_clip_prod_202610_03'
    ),
    (
        'ArtisanPrice-XGBoost',
        'v1.8.0',
        'production',
        '{"r2_score": 0.935, "mae_inr": 85.0}'::jsonb,
        'run_price_prod_202610_04'
    );

-- Refresh materialized views to initialize analytics
SELECT public.refresh_artifex_analytics();
