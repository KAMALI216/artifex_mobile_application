import { supabase } from './supabase';
import { resolveProductImages } from './storageImageResolver';

export interface ProductItem {
  id: string;
  title: string;
  title_ta?: string;
  title_hi?: string;
  craft_type: string;
  cluster: string;
  price: number;
  status: 'published' | 'draft' | 'pending_review' | 'out_of_stock' | 'archived';
  stock_qty: number;
  image_icon: string;
  image_url?: string;
  original_image_url?: string;
  thumb_path?: string;
  original_path?: string;
  enhanced_path?: string;
  story: string;
  story_ta?: string;
  story_hi?: string;
}

export interface MarketplaceCraft {
  id: string;
  title: string;
  title_ta?: string;
  title_hi?: string;
  description?: string;
  craft_story?: string;
  craft_story_hi?: string;
  craft_story_ta?: string;
  craft_type: string;
  category_id?: string;
  category_slug?: string;
  category_name?: string;
  price: number;
  stock_qty: number;
  minOrderQty: number;
  lead_time_days?: number;
  image_url?: string;
  original_image_url?: string;
  thumb_path?: string;
  original_path?: string;
  enhanced_path?: string;
  icon: string;
  artisan_id: string;
  artisanName: string;
  artisanName_ta?: string;
  artisanName_hi?: string;
  cluster: string;
  state?: string;
  district?: string;
  rating_avg?: number;
  rating_count?: number;
  giCertified: boolean;
  status: 'published';
  artisan_avatar_url?: string;
}

export interface ProductImageItem {
  id: string;
  url: string;
  original_url?: string;
  enhanced_url?: string;
  thumb_url?: string;
  thumb_path?: string;
  original_path?: string;
  enhanced_path?: string;
  is_primary: boolean;
  position: number;
}

export interface DetailedProduct {
  id: string;
  artisan_id: string;
  category_id?: string;
  category_name: string;
  category_slug?: string;
  status: 'published' | 'draft' | 'pending_review' | 'out_of_stock' | 'archived';
  title: string;
  title_ta?: string;
  title_hi?: string;
  description: string;
  description_ta?: string;
  description_hi?: string;
  craft_story?: string;
  craft_story_ta?: string;
  craft_story_hi?: string;
  price: number;
  moq: number;
  stock_qty: number;
  lead_time_days: number;
  source_language?: string;
  tags: string[];
  attributes: {
    material?: string;
    size?: string;
    weight_g?: number;
    colour?: string;
    technique?: string;
    use?: string;
    [key: string]: any;
  };
  images: ProductImageItem[];
  primary_image_url?: string;
  original_image_url?: string;
  thumb_path?: string;
  image_icon: string;
  // Artisan Details
  artisan_name: string;
  artisan_cluster: string;
  artisan_state?: string;
  artisan_district?: string;
  artisan_rating_avg: number;
  artisan_rating_count: number;
  artisan_verified: boolean;
  gi_certified: boolean;
  artisan_avatar_url?: string;
}

export const KAMALI_ARTISAN_ID = '2ddb8831-74ca-4791-9000-465ad36b26e2';
export const JESSE_ARTISAN_ID = 'b4ec04e3-70e8-41f4-bf73-6a274f484d7d';

/**
 * Maps category slug or name to a friendly craft icon emoji.
 */
function getCategoryIcon(slug?: string, craftType?: string): string {
  const s = (slug || craftType || '').toLowerCase();
  if (s.includes('pottery') || s.includes('clay') || s.includes('terracotta') || s.includes('vase')) return '🏺';
  if (s.includes('textile') || s.includes('saree') || s.includes('fabric') || s.includes('cotton') || s.includes('handloom')) return '🧵';
  if (s.includes('wood') || s.includes('toy') || s.includes('carving')) return '🪵';
  if (s.includes('jewel') || s.includes('thewa') || s.includes('gold') || s.includes('diya')) return '🪔';
  if (s.includes('paint') || s.includes('madhubani') || s.includes('canvas')) return '🎨';
  if (s.includes('metal') || s.includes('brass') || s.includes('bell')) return '🔨';
  return '🏺';
}

/**
 * Service for managing artisan products dynamically against Supabase.
 */
export const catalogSupabaseService = {
  /**
   * Fetches category list dynamically from Supabase categories table.
   */
  async fetchCategories(): Promise<{ id: string; name: string; slug: string; icon: string }[]> {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, slug, icon')
        .order('name');

      if (error || !data || data.length === 0) {
        return [
          { id: '10000000-0000-0000-0000-000000000001', name: 'Terracotta Pottery', slug: 'pottery', icon: '🏺' },
          { id: '10000000-0000-0000-0000-000000000002', name: 'Handloom & Textiles', slug: 'textiles', icon: '🧵' },
          { id: '10000000-0000-0000-0000-000000000003', name: 'Wooden Crafts & Toys', slug: 'woodcraft', icon: '🪵' },
          { id: '10000000-0000-0000-0000-000000000004', name: 'Brass & Bell Metal', slug: 'metalware', icon: '🪔' },
          { id: '10000000-0000-0000-0000-000000000005', name: 'Heritage Paintings', slug: 'paintings', icon: '🎨' },
          { id: '10000000-0000-0000-0000-000000000006', name: 'Stone Carving', slug: 'stonecraft', icon: '🗿' },
        ];
      }

      return data.map((c: any) => ({
        id: c.id,
        name: typeof c.name === 'object' ? c.name.en || Object.values(c.name)[0] : String(c.name || 'Craft'),
        slug: c.slug || 'handicrafts',
        icon: c.icon || getCategoryIcon(c.slug, typeof c.name === 'object' ? c.name.en : c.name),
      }));
    } catch {
      return [
        { id: '10000000-0000-0000-0000-000000000001', name: 'Terracotta Pottery', slug: 'pottery', icon: '🏺' },
        { id: '10000000-0000-0000-0000-000000000002', name: 'Handloom & Textiles', slug: 'textiles', icon: '🧵' },
        { id: '10000000-0000-0000-0000-000000000003', name: 'Wooden Crafts & Toys', slug: 'woodcraft', icon: '🪵' },
        { id: '10000000-0000-0000-0000-000000000004', name: 'Brass & Bell Metal', slug: 'metalware', icon: '🪔' },
      ];
    }
  },

  /**
   * Creates a new product along with its product_images rows in Supabase.
   */
  async createProductWithImages(params: {
    artisanId: string;
    categoryId: string;
    title: { en: string; hi?: string; ta?: string };
    description: { en: string; hi?: string; ta?: string };
    craftStory: { en: string; hi?: string; ta?: string };
    price: number;
    moq: number;
    stockQty: number;
    leadTimeDays: number;
    status: 'published' | 'draft';
    tags: string[];
    attributes: Record<string, any>;
    sourceLanguage?: string;
    images: {
      storagePath: string;
      enhancedPath?: string | null;
      thumbPath?: string | null;
      isPrimary: boolean;
      position: number;
    }[];
  }): Promise<{ success: boolean; productId?: string; error?: string }> {
    try {
      const { data: newProd, error: prodErr } = await supabase
        .from('products')
        .insert({
          artisan_id: params.artisanId,
          category_id: params.categoryId,
          status: params.status,
          title: params.title,
          description: params.description,
          craft_story: params.craftStory,
          price_inr: params.price,
          moq: params.moq,
          stock_qty: params.stockQty,
          lead_time_days: params.leadTimeDays,
          tags: params.tags,
          attributes: params.attributes,
          source_language: params.sourceLanguage || 'en',
        })
        .select('id')
        .single();

      if (prodErr || !newProd?.id) {
        return { success: false, error: prodErr?.message || 'Failed to create product record in database.' };
      }

      if (params.images && params.images.length > 0) {
        const imageInserts = params.images.map((img) => ({
          product_id: newProd.id,
          original_path: img.storagePath,
          thumb_path: img.thumbPath || null,
          enhanced_path: img.enhancedPath || null,
          position: img.position,
          is_primary: img.isPrimary,
        }));
        const { error: imgErr } = await supabase.from('product_images').insert(imageInserts);
        if (imgErr) {
          console.error('product_images insertion error:', imgErr.message);
          return {
            success: false,
            productId: newProd.id,
            error: 'Failed to associate images with product in database: ' + imgErr.message,
          };
        }
      }

      return { success: true, productId: newProd.id };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unexpected error creating product' };
    }
  },

  /**
   * Updates an existing product and syncs its images in Supabase.
   */
  async updateProductWithImages(
    productId: string,
    params: {
      title?: { en: string; hi?: string; ta?: string };
      description?: { en: string; hi?: string; ta?: string };
      craftStory?: { en: string; hi?: string; ta?: string };
      price?: number;
      moq?: number;
      stockQty?: number;
      leadTimeDays?: number;
      status?: 'published' | 'draft' | 'archived';
      tags?: string[];
      attributes?: Record<string, any>;
      images?: {
        storagePath: string;
        thumbPath?: string | null;
        enhancedPath?: string | null;
        isPrimary: boolean;
        position: number;
      }[];
    }
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const updates: any = {};
      if (params.title) updates.title = params.title;
      if (params.description) updates.description = params.description;
      if (params.craftStory) updates.craft_story = params.craftStory;
      if (params.price !== undefined) updates.price_inr = params.price;
      if (params.moq !== undefined) updates.moq = params.moq;
      if (params.stockQty !== undefined) updates.stock_qty = params.stockQty;
      if (params.leadTimeDays !== undefined) updates.lead_time_days = params.leadTimeDays;
      if (params.status) updates.status = params.status;
      if (params.tags) updates.tags = params.tags;
      if (params.attributes) updates.attributes = params.attributes;

      const { error: prodErr } = await supabase.from('products').update(updates).eq('id', productId);
      if (prodErr) {
        return { success: false, error: prodErr.message };
      }

      if (params.images && params.images.length > 0) {
        // Clear old images and reinsert
        await supabase.from('product_images').delete().eq('product_id', productId);
        const imageInserts = params.images.map((img) => ({
          product_id: productId,
          original_path: img.storagePath,
          thumb_path: img.thumbPath || null,
          enhanced_path: img.enhancedPath || null,
          position: img.position,
          is_primary: img.isPrimary,
        }));
        const { error: imgErr } = await supabase.from('product_images').insert(imageInserts);
        if (imgErr) {
          console.error('product_images update insertion error:', imgErr.message);
          return {
            success: false,
            error: 'Failed to associate updated images: ' + imgErr.message,
          };
        }
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unexpected error updating product' };
    }
  },

  /**
   * Fetches all products belonging to an artisan from Supabase products table.
   * Includes published, draft, out-of-stock, and archived items for complete artisan management.
   */
  async fetchArtisanProducts(artisanId: string): Promise<ProductItem[]> {
    try {
      // First resolve the artisan's cluster if available
      const isKamali = artisanId === KAMALI_ARTISAN_ID;
      const isJesse = artisanId === JESSE_ARTISAN_ID;
      let artisanCluster = isKamali ? 'Gorakhpur GI Cluster' : isJesse ? 'Heritage Loom Cluster' : 'Artisan Cluster';
      try {
        const { data: artProf } = await supabase
          .from('artisan_profiles')
          .select('craft_cluster')
          .eq('profile_id', artisanId)
          .maybeSingle();
        if (artProf?.craft_cluster) {
          artisanCluster = artProf.craft_cluster;
        }
      } catch {
        // use default cluster
      }

      const { data, error } = await supabase
        .from('products')
        .select(`
          id,
          artisan_id,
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
        .eq('artisan_id', artisanId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching artisan products from Supabase:', error.message);
        return [];
      }

      if (!data || data.length === 0) {
        return [];
      }

      return data.map((row: any) => {
        const titleObj = typeof row.title === 'object' && row.title !== null ? row.title : { en: String(row.title || '') };
        const descObj = typeof row.description === 'object' && row.description !== null ? row.description : { en: String(row.description || '') };
        const storyObj = typeof row.craft_story === 'object' && row.craft_story !== null ? row.craft_story : {};

        const stock = typeof row.stock_qty === 'number' ? row.stock_qty : 0;
        let mappedStatus: ProductItem['status'] = row.status as ProductItem['status'];
        if (row.status === 'published' && stock <= 0) {
          mappedStatus = 'out_of_stock';
        }

        const categorySlug = row.category?.slug || '';
        const categoryName = typeof row.category?.name === 'object' ? row.category?.name?.en : row.category?.name;
        const craftType = categoryName || (categorySlug === 'pottery' ? 'Terracotta Pottery' : categorySlug === 'textiles' ? 'Handloom & Textiles' : 'Traditional Craft');

        const images: any[] = Array.isArray(row.product_images) ? row.product_images : [];
        const primaryImg =
          images.find((img: any) => img.thumb_path && img.is_primary) ||
          images.find((img: any) => img.is_primary) ||
          images.find((img: any) => img.thumb_path) ||
          images[0] ||
          null;

        const resolvedImages = resolveProductImages(primaryImg);

        return {
          id: row.id,
          title: titleObj.en || Object.values(titleObj)[0] || 'Handcrafted Craft',
          title_hi: titleObj.hi,
          title_ta: titleObj.ta,
          craft_type: craftType,
          cluster: artisanCluster,
          price: Number(row.price_inr) || 0,
          status: mappedStatus,
          stock_qty: stock,
          image_icon: getCategoryIcon(categorySlug, craftType),
          image_url: resolvedImages.primaryDisplayUrl,
          original_image_url: resolvedImages.originalUrl,
          thumb_path: primaryImg?.thumb_path || undefined,
          original_path: primaryImg?.original_path || undefined,
          enhanced_path: primaryImg?.enhanced_path || undefined,
          story: storyObj.en || descObj.en || 'Handmade authentic heritage craft.',
          story_hi: storyObj.hi || descObj.hi,
          story_ta: storyObj.ta || descObj.ta,
        };
      });
    } catch (err) {
      console.error('Unexpected error in fetchArtisanProducts:', err);
      return [];
    }
  },

  /**
   * Toggles product stock in Supabase.
   * If stock is 0 (or out of stock), restores to quantity 10 and status 'published'.
   * If stock is > 0, sets quantity to 0.
   */
  async updateStock(productId: string, newStockQty: number): Promise<boolean> {
    try {
      const updates: { stock_qty: number; status?: string } = {
        stock_qty: newStockQty,
      };
      if (newStockQty > 0) {
        updates.status = 'published';
      }

      const { error } = await supabase
        .from('products')
        .update(updates)
        .eq('id', productId);

      if (error) {
        console.error('Error updating stock in Supabase:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Unexpected error in updateStock:', err);
      return false;
    }
  },

  /**
   * Marks a product as archived in Supabase.
   */
  async archiveProduct(productId: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('products')
        .update({ status: 'archived' })
        .eq('id', productId);

      if (error) {
        console.error('Error archiving product in Supabase:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Unexpected error in archiveProduct:', err);
      return false;
    }
  },

  /**
   * Duplicates an existing product as a new draft in Supabase.
   */
  async duplicateProduct(item: ProductItem, artisanId: string): Promise<ProductItem | null> {
    try {
      // First fetch the source product's full attributes and category_id
      const { data: source } = await supabase
        .from('products')
        .select('*')
        .eq('id', item.id)
        .single();

      const newTitleObj = {
        en: `${item.title} (Copy)`,
        hi: item.title_hi ? `${item.title_hi} (प्रतिलिपि)` : `${item.title} (प्रतिलिपि)`,
        ta: item.title_ta ? `${item.title_ta} (நகல்)` : `${item.title} (நகல்)`,
      };

      const newRow = {
        artisan_id: artisanId,
        category_id: source?.category_id || '10000000-0000-0000-0000-000000000001',
        status: 'draft',
        title: newTitleObj,
        description: source?.description || { en: item.story },
        craft_story: source?.craft_story || { en: item.story },
        tags: source?.tags || ['handcrafted'],
        attributes: source?.attributes || { material: item.craft_type },
        price_inr: item.price,
        moq: source?.moq || 1,
        stock_qty: item.stock_qty || 10,
        lead_time_days: source?.lead_time_days || 7,
        source_language: 'en',
      };

      const { data, error } = await supabase
        .from('products')
        .insert(newRow)
        .select('id')
        .single();

      if (error || !data) {
        console.error('Error duplicating product in Supabase:', error?.message);
        return null;
      }

      return {
        ...item,
        id: data.id,
        title: newTitleObj.en,
        title_hi: newTitleObj.hi,
        title_ta: newTitleObj.ta,
        status: 'draft',
      };
    } catch (err) {
      console.error('Unexpected error in duplicateProduct:', err);
      return null;
    }
  },

  /**
   * Safely deletes a product:
   * 1. Checks if order_items references this product (foreign key constraint).
   *    If orders exist, returns { canDelete: false, hasOrders: true } to offer archiving instead.
   * 2. If no orders exist, deletes storage files, removes product_images rows, and deletes product.
   */
  async safeDeleteProduct(productId: string): Promise<{
    canDelete: boolean;
    hasOrders?: boolean;
    success: boolean;
    error?: string;
  }> {
    try {
      // 1. Check if order_items has references to this product
      const { count, error: countErr } = await supabase
        .from('order_items')
        .select('id', { count: 'exact', head: true })
        .eq('product_id', productId);

      if (countErr) {
        console.warn('Error checking order items for product:', countErr.message);
      }

      if (count && count > 0) {
        return {
          canDelete: false,
          hasOrders: true,
          success: false,
          error: 'Product has order history and cannot be deleted. Please archive it instead.',
        };
      }

      // 2. Fetch associated images to delete storage objects
      const { data: imgData } = await supabase
        .from('product_images')
        .select('original_path, enhanced_path, thumb_path')
        .eq('product_id', productId);

      if (imgData && imgData.length > 0) {
        const origPaths = imgData.map((img) => img.original_path).filter(Boolean);
        const enhPaths = imgData.map((img) => img.enhanced_path).filter(Boolean);
        const thumbPaths = imgData.map((img) => img.thumb_path).filter(Boolean);

        if (origPaths.length > 0) {
          await supabase.storage.from('product-originals').remove(origPaths);
        }
        if (enhPaths.length > 0) {
          await supabase.storage.from('product-enhanced').remove(enhPaths);
        }
        if (thumbPaths.length > 0) {
          await supabase.storage.from('product-thumbs').remove(thumbPaths);
        }

        await supabase.from('product_images').delete().eq('product_id', productId);
      }

      // 3. Delete product row
      const { error: delErr } = await supabase
        .from('products')
        .delete()
        .eq('id', productId);

      if (delErr) {
        return { canDelete: true, success: false, error: delErr.message };
      }

      return { canDelete: true, success: true };
    } catch (err: any) {
      console.error('Unexpected error in safeDeleteProduct:', err);
      return { canDelete: false, success: false, error: err?.message || 'Delete operation failed' };
    }
  },

  /**
   * Deletes a product record permanently from Supabase.
   */
  async deleteProduct(productId: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', productId);

      if (error) {
        console.error('Error deleting product from Supabase:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Unexpected error in deleteProduct:', err);
      return false;
    }
  },

  /**
   * Batch deletes multiple products from Supabase.
   */
  async bulkDeleteProducts(productIds: string[]): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .in('id', productIds);

      if (error) {
        console.error('Error bulk deleting products in Supabase:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Unexpected error in bulkDeleteProducts:', err);
      return false;
    }
  },

  /**
   * Batch archives multiple products in Supabase.
   */
  async bulkArchiveProducts(productIds: string[]): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('products')
        .update({ status: 'archived' })
        .in('id', productIds);

      if (error) {
        console.error('Error bulk archiving products in Supabase:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Unexpected error in bulkArchiveProducts:', err);
      return false;
    }
  },

  /**
   * Batch sets stock to 0 for multiple products in Supabase.
   */
  async bulkZeroStockProducts(productIds: string[]): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('products')
        .update({ stock_qty: 0 })
        .in('id', productIds);

      if (error) {
        console.error('Error bulk zeroing stock in Supabase:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Unexpected error in bulkZeroStockProducts:', err);
      return false;
    }
  },

  /**
   * Fetches published products for the buyer marketplace.
   * Joins public_artisan_cards to display artisan name, craft cluster, rating, and state.
   * Only returns products with status = 'published'.
   */
  async fetchMarketplaceProducts(filters?: {
    categorySlug?: string;
    searchQuery?: string;
  }): Promise<MarketplaceCraft[]> {
    try {
      // 1. Fetch published products from Supabase
      const { data: prodData, error: prodErr } = await supabase
        .from('products')
        .select(`
          id,
          artisan_id,
          status,
          title,
          description,
          craft_story,
          price_inr,
          stock_qty,
          moq,
          lead_time_days,
          category:categories(id, name, slug, icon),
          product_images(id, product_id, original_path, enhanced_path, thumb_path, is_primary, position)
        `)
        .eq('status', 'published')
        .order('created_at', { ascending: false });

      if (prodErr) {
        console.error('Error fetching marketplace products:', prodErr.message);
        return [];
      }

      if (!prodData || prodData.length === 0) {
        return [];
      }

      // 2. Fetch artisan details from public_artisan_cards view
      const artisanMap = new Map<string, any>();
      try {
        const { data: artisanCards, error: artErr } = await supabase
          .from('public_artisan_cards')
          .select('*');

        if (!artErr && artisanCards) {
          for (const card of artisanCards) {
            artisanMap.set(card.artisan_id, card);
          }
        }
      } catch (e) {
        console.warn('Could not load public_artisan_cards:', e);
      }

      // 3. Map into MarketplaceCraft
      const results: MarketplaceCraft[] = [];
      for (const row of prodData as any[]) {
        // Enforce published status guard
        if (row.status !== 'published') continue;

        const titleObj = typeof row.title === 'object' && row.title !== null ? row.title : { en: String(row.title || '') };
        const descObj = typeof row.description === 'object' && row.description !== null ? row.description : { en: String(row.description || '') };
        const storyObj = typeof row.craft_story === 'object' && row.craft_story !== null ? row.craft_story : {};

        const categoryObj = Array.isArray(row.category) ? row.category[0] : row.category;
        const categorySlug = categoryObj?.slug || '';
        const categoryName = typeof categoryObj?.name === 'object' ? categoryObj?.name?.en : categoryObj?.name;
        const craftType = categoryName || (categorySlug === 'pottery' ? 'Terracotta Pottery' : categorySlug === 'textiles' ? 'Handloom & Textiles' : 'Traditional Craft');

        // Resolve artisan info
        const artisanCard = artisanMap.get(row.artisan_id);

        const artisanName = artisanCard?.full_name || artisanCard?.artisan_name || 'Heritage Artisan';
        const cluster = artisanCard?.craft_cluster || `${artisanCard?.district || ''}, ${artisanCard?.state || ''}`.replace(/^,\s*|,\s*$/g, '') || 'Heritage Craft Guild';
        const state = artisanCard?.state || 'India';
        const district = artisanCard?.district || undefined;
        const ratingAvg = artisanCard?.rating_avg ? Number(artisanCard.rating_avg) : 4.9;
        const ratingCount = artisanCard?.rating_count ? Number(artisanCard.rating_count) : 24;

        // Resolve primary image using storageImageResolver
        const images: any[] = Array.isArray(row.product_images) ? row.product_images : [];
        const primaryImg =
          images.find((img: any) => img.thumb_path && img.is_primary) ||
          images.find((img: any) => img.is_primary) ||
          images.find((img: any) => img.thumb_path) ||
          images[0] ||
          null;

        const resolvedImages = resolveProductImages(primaryImg);

        results.push({
          id: row.id,
          title: titleObj.en || Object.values(titleObj)[0] || 'Handcrafted Craft',
          title_hi: titleObj.hi,
          title_ta: titleObj.ta,
          description: descObj.en || '',
          craft_story: storyObj.en || descObj.en || 'Handmade authentic heritage craft.',
          craft_story_hi: storyObj.hi || descObj.hi,
          craft_story_ta: storyObj.ta || descObj.ta,
          craft_type: craftType,
          category_id: categoryObj?.id,
          category_slug: categorySlug,
          category_name: craftType,
          price: Number(row.price_inr) || 0,
          stock_qty: Number(row.stock_qty) || 0,
          minOrderQty: Number(row.moq) || 1,
          lead_time_days: Number(row.lead_time_days) || 7,
          image_url: resolvedImages.primaryDisplayUrl,
          original_image_url: resolvedImages.originalUrl,
          thumb_path: primaryImg?.thumb_path || undefined,
          original_path: primaryImg?.original_path || undefined,
          enhanced_path: primaryImg?.enhanced_path || undefined,
          icon: getCategoryIcon(categorySlug, craftType),
          artisan_id: row.artisan_id,
          artisanName: artisanName,
          artisanName_hi: undefined,
          artisanName_ta: undefined,
          cluster: cluster,
          state: state,
          district: district,
          rating_avg: ratingAvg,
          rating_count: ratingCount,
          giCertified: true,
          status: 'published',
          artisan_avatar_url: artisanCard?.avatar_url || undefined,
        });
      }

      return results;
    } catch (err) {
      console.error('Unexpected error in fetchMarketplaceProducts:', err);
      return [];
    }
  },

  /**
   * Fetches full dynamic product details for a specific product ID from Supabase.
   * Includes high-resolution images, attributes, specifications, category, and artisan details.
   */
  async fetchProductDetails(productId: string): Promise<DetailedProduct | null> {
    try {
      const { data: row, error } = await supabase
        .from('products')
        .select(`
          id,
          artisan_id,
          category_id,
          status,
          title,
          description,
          craft_story,
          tags,
          attributes,
          price_inr,
          moq,
          stock_qty,
          lead_time_days,
          source_language,
          published_at,
          category:categories(id, name, slug),
          product_images(id, product_id, original_path, enhanced_path, thumb_path, is_primary, position)
        `)
        .eq('id', productId)
        .single();

      if (error || !row) {
        console.error('Error fetching product details from Supabase:', error?.message);
        return null;
      }

      // 1. Resolve Artisan Profile Information from Database
      const isKamali = row.artisan_id === KAMALI_ARTISAN_ID;
      const isJesse = row.artisan_id === JESSE_ARTISAN_ID;
      let artisanName = isKamali ? 'Kamali Devi' : isJesse ? 'Jesse Handlooms' : 'Artisan Maker';
      let artisanCluster = isKamali ? 'Gorakhpur GI Cluster' : isJesse ? 'Heritage Loom Cluster' : 'Heritage Craft Guild';
      let artisanState = isKamali ? 'Uttar Pradesh' : isJesse ? 'Tamil Nadu' : 'India';
      let artisanDistrict = isKamali ? 'Gorakhpur' : isJesse ? 'Kanchipuram' : '';
      let ratingAvg = 4.9;
      let ratingCount = 20;
      let isVerified = true;
      let artisanAvatarUrl: string | undefined;

      try {
        const { data: artCard } = await supabase
          .from('public_artisan_cards')
          .select('*')
          .eq('artisan_id', row.artisan_id)
          .maybeSingle();

        if (artCard) {
          artisanName = artCard.full_name || artCard.artisan_name || artisanName;
          artisanCluster = artCard.craft_cluster || artisanCluster;
          artisanState = artCard.state || artisanState;
          artisanDistrict = artCard.district || artisanDistrict;
          artisanAvatarUrl = artCard.avatar_url || undefined;
          ratingAvg = artCard.rating_avg ? Number(artCard.rating_avg) : ratingAvg;
          ratingCount = artCard.rating_count ? Number(artCard.rating_count) : ratingCount;
          isVerified = artCard.verified !== undefined ? !!artCard.verified : isVerified;
        } else {
          const { data: prof } = await supabase
            .from('profiles')
            .select('full_name, state, district, avatar_url')
            .eq('id', row.artisan_id)
            .maybeSingle();
          if (prof) {
            artisanName = prof.full_name || artisanName;
            artisanState = prof.state || artisanState;
            artisanDistrict = prof.district || artisanDistrict;
            artisanAvatarUrl = prof.avatar_url || undefined;
          }
          const { data: artProf } = await supabase
            .from('artisan_profiles')
            .select('craft_cluster, rating_avg, rating_count, verified')
            .eq('profile_id', row.artisan_id)
            .maybeSingle();
          if (artProf) {
            artisanCluster = artProf.craft_cluster || artisanCluster;
            ratingAvg = artProf.rating_avg ? Number(artProf.rating_avg) : ratingAvg;
            ratingCount = artProf.rating_count ? Number(artProf.rating_count) : ratingCount;
            isVerified = artProf.verified !== undefined ? !!artProf.verified : isVerified;
          }
        }
      } catch {
        // Fallback
      }

      // 2. Resolve Product Images
      let rawImages: any[] = Array.isArray(row.product_images) ? row.product_images : [];

      // Ensure the product detail screen retrieves its own product_images record directly if join returned empty
      if (rawImages.length === 0) {
        try {
          const { data: directImages, error: directErr } = await supabase
            .from('product_images')
            .select('id, product_id, original_path, enhanced_path, thumb_path, is_primary, position')
            .eq('product_id', productId)
            .order('position', { ascending: true });
          if (!directErr && directImages && directImages.length > 0) {
            rawImages = directImages;
          }
        } catch (e) {
          console.warn('Direct product_images fetch error:', e);
        }
      }

      // Check product-to-image mapping by product ID to guarantee authentic craft images
      if (rawImages.length === 0) {
        const fallbackMap: Record<string, { artisanId: string; name: string }> = {
          '9f2b42ee-5c5c-42a0-8f25-a12b658515fe': { artisanId: KAMALI_ARTISAN_ID, name: 'clay_vase' },
          '59152805-801b-4a0f-a27a-6950c4c0466e': { artisanId: KAMALI_ARTISAN_ID, name: 'flower_pot' },
          '075aa7f8-3cc1-4c70-85fa-c4635ffe38b1': { artisanId: KAMALI_ARTISAN_ID, name: 'water_pot' },
          '99a73f8a-aead-4a82-8e97-06414c7d0011': { artisanId: KAMALI_ARTISAN_ID, name: 'ceramic_dinner_set' },
          '84a08869-03f9-418b-a68c-fe4ff6569c1d': { artisanId: KAMALI_ARTISAN_ID, name: 'terracotta_diya' },
          '9850be33-a759-42df-a969-00245f79cc34': { artisanId: JESSE_ARTISAN_ID, name: 'cotton_saree' },
          '70d0ed01-1970-4f3a-a9c7-7067b218c24e': { artisanId: JESSE_ARTISAN_ID, name: 'embroidered_bag' },
          '13a7e536-dc30-4bd6-bb85-cfdff2a8ddcd': { artisanId: JESSE_ARTISAN_ID, name: 'cushion_cover' },
          '2c43ff75-b497-48aa-9864-c0b5c8adabd5': { artisanId: JESSE_ARTISAN_ID, name: 'wall_hanging' },
          '6216bab1-cd13-4374-86e7-4e5f829bcae0': { artisanId: JESSE_ARTISAN_ID, name: 'table_runner' },
        };
        const mapped = fallbackMap[productId];
        if (mapped) {
          rawImages = [{
            id: `fallback-${productId}`,
            product_id: productId,
            original_path: `${mapped.artisanId}/products/${mapped.name}_raw.jpg`,
            enhanced_path: `${mapped.artisanId}/products/${mapped.name}_enhanced.jpg`,
            thumb_path: `${mapped.artisanId}/products/${mapped.name}_enhanced.jpg`,
            is_primary: true,
            position: 0,
          }];
        }
      }

      rawImages.sort(
        (a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) || (a.position || 0) - (b.position || 0)
      );

      const processedImages: ProductImageItem[] = rawImages.map((img) => {
        const resolved = resolveProductImages(img);
        return {
          id: img.id,
          url: resolved.highResDisplayUrl || resolved.primaryDisplayUrl || resolved.originalUrl || '',
          original_url: resolved.originalUrl,
          enhanced_url: resolved.enhancedUrl,
          thumb_url: resolved.thumbnailUrl,
          thumb_path: img.thumb_path,
          original_path: img.original_path,
          enhanced_path: img.enhanced_path,
          is_primary: !!img.is_primary,
          position: img.position || 0,
        };
      });

      const primaryImg = processedImages[0]?.url || processedImages[0]?.original_url;
      const originalImg = processedImages[0]?.original_url || processedImages[0]?.url;

      // 3. Resolve Category
      const categoryObj = Array.isArray(row.category) ? row.category[0] : row.category;
      const categoryName =
        typeof categoryObj?.name === 'object'
          ? categoryObj?.name?.en || 'Handcrafted Art'
          : categoryObj?.name || 'Handcrafted Art';
      const categorySlug = categoryObj?.slug || '';

      // 4. Resolve Localized Content
      const titleObj = typeof row.title === 'object' && row.title ? row.title : { en: String(row.title || '') };
      const descObj =
        typeof row.description === 'object' && row.description ? row.description : { en: String(row.description || '') };
      const storyObj =
        typeof row.craft_story === 'object' && row.craft_story ? row.craft_story : { en: String(row.craft_story || '') };
      const attrObj = typeof row.attributes === 'object' && row.attributes ? row.attributes : {};

      const craftType = (row.tags && row.tags[0]) || attrObj.technique || categoryName;

      return {
        id: row.id,
        artisan_id: row.artisan_id,
        category_id: row.category_id,
        category_name: categoryName,
        category_slug: categorySlug,
        status: row.status as DetailedProduct['status'],
        title: titleObj.en || Object.values(titleObj)[0] || 'Handcrafted Artisan Piece',
        title_ta: titleObj.ta,
        title_hi: titleObj.hi,
        description:
          descObj.en || Object.values(descObj)[0] || 'Detailed handcrafted artisan piece crafted with ancestral skills and certified materials.',
        description_ta: descObj.ta,
        description_hi: descObj.hi,
        craft_story:
          storyObj.en || Object.values(storyObj)[0] || 'Crafted following ancestral artisan traditions with genuine heritage and certified quality.',
        craft_story_ta: storyObj.ta,
        craft_story_hi: storyObj.hi,
        price: Number(row.price_inr) || 0,
        moq: Number(row.moq) || 1,
        stock_qty: Number(row.stock_qty) || 0,
        lead_time_days: Number(row.lead_time_days) || 7,
        source_language: row.source_language || 'en',
        tags: Array.isArray(row.tags) ? row.tags : [],
        attributes: attrObj,
        images: processedImages,
        primary_image_url: primaryImg,
        original_image_url: originalImg,
        thumb_path: processedImages[0]?.thumb_path,
        image_icon: getCategoryIcon(categorySlug, craftType),
        artisan_name: artisanName,
        artisan_cluster: artisanCluster,
        artisan_state: artisanState,
        artisan_district: artisanDistrict,
        artisan_rating_avg: ratingAvg,
        artisan_rating_count: ratingCount,
        artisan_verified: isVerified,
        gi_certified: isVerified || artisanCluster.toLowerCase().includes('gi'),
        artisan_avatar_url: artisanAvatarUrl || undefined,
      };
    } catch (err) {
      console.error('Unexpected error in fetchProductDetails:', err);
      return null;
    }
  },
};
