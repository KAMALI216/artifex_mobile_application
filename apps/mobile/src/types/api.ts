/**
 * API Types generated / aligned with Artifex FastAPI and Supabase Schema.
 */

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
    timestamp: string;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface Category {
  id: string;
  slug: string;
  name: Record<string, string>;
  icon?: string;
  typical_materials: string[];
}

export interface ProductAttribute {
  material: string;
  size: string;
  weight_g: number;
  colour: string;
  technique: string;
  use: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  original_path: string;
  enhanced_path?: string;
  thumb_path?: string;
  position: number;
  is_primary: boolean;
  enhancement_meta?: {
    steps?: string[];
    psnr?: number;
    ssim?: number;
    delta_e?: number;
    guardrail_passed?: boolean;
  };
}

export interface CostSheet {
  id: string;
  product_id: string;
  material_cost: number;
  labour_hours: number;
  labour_rate_hr: number;
  skill_level: number;
  packaging_cost: number;
  delivery_cost: number;
  desired_margin_pct: number;
}

export interface PriceSuggestion {
  id: string;
  product_id: string;
  suggested_price: number;
  price_low?: number;
  price_high?: number;
  breakdown: Record<string, unknown>;
  explanation?: Record<string, string>;
  accepted: boolean;
  final_price?: number;
}

export interface Product {
  id: string;
  artisan_id: string;
  category_id: string;
  status: 'draft' | 'pending_review' | 'published' | 'archived';
  title: Record<string, string>;
  description: Record<string, string>;
  craft_story?: Record<string, string>;
  tags: string[];
  attributes: ProductAttribute;
  price_inr: number;
  moq: number;
  stock_qty: number;
  lead_time_days: number;
  source_language: string;
  ai_generated: boolean;
  ai_confidence?: number;
  images?: ProductImage[];
  cost_sheet?: CostSheet;
  price_suggestion?: PriceSuggestion;
  created_at: string;
  updated_at: string;
}

export interface RFQ {
  id: string;
  buyer_id: string;
  category_id: string;
  title: string;
  spec: Record<string, unknown>;
  qty: number;
  target_price?: number;
  needed_by?: string;
  status: 'open' | 'quoted' | 'accepted' | 'closed' | 'expired';
  quotes_count?: number;
  created_at: string;
}

export interface RFQQuote {
  id: string;
  rfq_id: string;
  artisan_id: string;
  product_id?: string;
  unit_price: number;
  qty: number;
  lead_time_days: number;
  note?: string;
  status: string;
  created_at: string;
}

export interface Order {
  id: string;
  buyer_id: string;
  artisan_id: string;
  rfq_id?: string;
  status: 'enquiry' | 'negotiation' | 'confirmed' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered' | 'cancelled';
  subtotal: number;
  shipping: number;
  total: number;
  ship_address: Record<string, unknown>;
  tracking_no?: string;
  carrier?: string;
  expected_delivery?: string;
  created_at: string;
}

export interface DailyInsight {
  date: string;
  total_sales: number;
  orders_count: number;
  units_sold: number;
}

export type TrustBadge = 'master_artisan' | 'trusted_seller' | 'emerging_artisan' | 'top_rated';

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  text: string;
  original_text?: string;
  translated_text?: string;
  audio_url?: string;
  transcript?: string;
  attachments?: string[];
  is_read: boolean;
  created_at: string;
}

export interface OrderEvent {
  id: string;
  order_id: string;
  from_status: string;
  to_status: string;
  note?: string;
  created_at: string;
}

export interface Review {
  id: string;
  order_id: string;
  product_id?: string;
  buyer_id: string;
  artisan_id: string;
  rating: number;
  comment?: string;
  artisan_reply?: string;
  created_at: string;
}

export interface ModerationItem {
  id: string;
  content_id: string;
  content_type: 'product' | 'image' | 'story' | 'review';
  flag_type: 'nsfw' | 'duplicate' | 'prohibited' | 'price_anomaly';
  score?: number;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface UserReport {
  id: string;
  reporter_id: string;
  reported_id: string;
  reason: string;
  status: 'pending' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface ArtisanVerificationItem {
  artisan_id: string;
  business_name: string;
  craft_categories: string[];
  state: string;
  district: string;
  verified: boolean;
  id_document_url?: string;
  created_at: string;
}

