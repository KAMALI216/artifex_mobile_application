import { supabase } from './supabase';

export type StorageBucket = 'product-thumbs' | 'product-originals' | 'product-enhanced' | 'avatars';

/**
 * In-memory TTL cache for signed URLs to prevent regenerating them on every render.
 * Key: `${bucket}:${cleanPath}`
 */
interface SignedUrlCacheEntry {
  url: string;
  expiresAt: number; // Unix timestamp in ms
}

const signedUrlCache = new Map<string, SignedUrlCacheEntry>();

/**
 * In-memory negative cache for missing/non-existent storage objects to prevent
 * hammering Supabase Storage and flooding console logs on every component render.
 * Key: `${bucket}:${cleanPath}`
 * Value: timestamp when marked missing (Unix ms)
 */
const missingObjectsCache = new Map<string, number>();

/**
 * Set of object keys for which a warning has already been logged.
 * Guarantees that warning logs for missing objects appear at most once per session.
 */
const warnedMissingObjects = new Set<string>();

/**
 * In-flight promise cache to prevent duplicate concurrent network requests for the same object.
 */
const inFlightRequests = new Map<string, Promise<string | undefined>>();

/**
 * Default duration for negative caching: 1 hour (3600000 ms).
 */
export const NEGATIVE_CACHE_TTL_MS = 60 * 60 * 1000;

/**
 * Known legacy seed original filenames that are known to be absent from remote storage.
 * Note: All 35 active craft products (including Dhokra) have been confirmed present in storage.
 */
const KNOWN_MISSING_ORIGINALS = new Set<string>([
  'dhokra tribal horse figurine.jpg',
  'dhokra tribal couple sculpture.jpg',
  'dhokra decorative diya.jpg',
  'dhokra tribal bell.jpg',
  'dhokra elephant figurine.jpg',
]);

/**
 * Checks if an original filename is a known missing legacy seed asset.
 */
export function isKnownMissingOriginal(rawPath: string | null | undefined): boolean {
  if (!rawPath) return false;
  const cleaned = cleanStoragePath(rawPath, 'product-originals').toLowerCase();
  return KNOWN_MISSING_ORIGINALS.has(cleaned);
}

/**
 * Normalizes a storage path by:
 * 1. Trimming whitespace and leading/trailing slashes.
 * 2. Stripping redundant bucket name prefixes (e.g. 'product-thumbs/', 'product-originals/', etc.)
 *    so that Supabase storage calls do not produce duplicated bucket paths.
 */
export function cleanStoragePath(rawPath: string | null | undefined, targetBucket?: StorageBucket): string {
  if (!rawPath) return '';
  let cleaned = rawPath.trim();

  // Strip query parameters if present (e.g. ?token=...)
  cleaned = cleaned.split('?')[0].trim();

  // Strip full HTTP/HTTPS URL storage prefix if present
  const urlPrefixMatch = cleaned.match(/https?:\/\/[^/]+\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+)/i);
  if (urlPrefixMatch) {
    cleaned = urlPrefixMatch[2];
  }

  // Strip leading slashes
  cleaned = cleaned.replace(/^\/+/, '');

  // Strip known bucket prefixes if present at the start of the path
  const knownBuckets: StorageBucket[] = ['product-thumbs', 'product-originals', 'product-enhanced', 'avatars'];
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

/**
 * Checks whether an object is currently recorded in the negative cache.
 */
export function isMissingObject(bucket: StorageBucket, rawPath: string | null | undefined): boolean {
  if (!rawPath) return false;
  const path = cleanStoragePath(rawPath, bucket);
  if (!path) return false;

  const lowerPath = path.toLowerCase();
  // Check known missing originals
  if (bucket === 'product-originals' && isKnownMissingOriginal(lowerPath)) {
    return true;
  }

  const cacheKey = `${bucket}:${lowerPath}`;
  const timestamp = missingObjectsCache.get(cacheKey);
  if (!timestamp) return false;

  if (Date.now() - timestamp > NEGATIVE_CACHE_TTL_MS) {
    missingObjectsCache.delete(cacheKey);
    return false;
  }

  return true;
}

/**
 * Records an object as missing in the negative cache.
 */
export function markObjectAsMissing(bucket: StorageBucket, rawPath: string | null | undefined): void {
  if (!rawPath) return;
  const path = cleanStoragePath(rawPath, bucket);
  if (!path) return;
  const cacheKey = `${bucket}:${path.toLowerCase()}`;
  missingObjectsCache.set(cacheKey, Date.now());
}

/**
 * Clears the negative cache (primarily for tests or manual refreshes).
 */
export function clearMissingObjectsCache(): void {
  missingObjectsCache.clear();
  warnedMissingObjects.clear();
}

/**
 * Clears the signed URL cache (primarily for tests).
 */
export function clearSignedUrlCache(): void {
  signedUrlCache.clear();
  inFlightRequests.clear();
}

/**
 * Logs a missing object warning at most once per path across the application lifetime.
 */
function logMissingObjectWarning(bucket: StorageBucket, path: string, errorMessage?: string): void {
  const warnKey = `${bucket}:${path.toLowerCase()}`;
  if (!warnedMissingObjects.has(warnKey)) {
    warnedMissingObjects.add(warnKey);
    console.warn(`[storageImageResolver] Failed to create signed URL for ${bucket}/${path}: ${errorMessage || 'Object not found'}`);
  }
}

/**
 * Gets a clean public URL for a storage object.
 * NOTE: Call this only for public buckets (product-enhanced, product-thumbs, avatars).
 * For private buckets like product-originals, use getStorageSignedUrl instead.
 */
export function getStoragePublicUrl(bucket: StorageBucket, rawPath: string | null | undefined): string | undefined {
  if (!rawPath) return undefined;
  const path = cleanStoragePath(rawPath, bucket);
  if (!path) return undefined;

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  if (!data?.publicUrl) return undefined;
  try {
    return encodeURI(decodeURI(data.publicUrl));
  } catch {
    return data.publicUrl;
  }
}

/**
 * Generates or retrieves a cached signed URL for private buckets (e.g., product-originals).
 * Caches in-memory with a 60-second safety buffer before expiration.
 * Utilizes negative caching and single-warning throttling so missing objects never stall the app.
 */
export async function getStorageSignedUrl(
  bucket: StorageBucket,
  rawPath: string | null | undefined,
  expirySeconds = 3600
): Promise<string | undefined> {
  if (!rawPath) return undefined;
  const path = cleanStoragePath(rawPath, bucket);
  if (!path) return undefined;

  // 1. Negative cache check: if previously detected or known missing, return immediately
  if (isMissingObject(bucket, path)) {
    return undefined;
  }

  const cacheKey = `${bucket}:${path}`;
  const now = Date.now();
  const cached = signedUrlCache.get(cacheKey);

  // Return cached signed URL if valid for at least another 60 seconds
  if (cached && cached.expiresAt > now + 60000) {
    return cached.url;
  }

  // Deduplicate concurrent in-flight requests for the exact same object
  const existingInFlight = inFlightRequests.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const fetchPromise = (async () => {
    try {
      const storageApi = supabase.storage.from(bucket);
      if (typeof storageApi?.createSignedUrl !== 'function') {
        if (bucket !== 'product-originals') {
          const fallbackUrl = getStoragePublicUrl(bucket, path);
          if (fallbackUrl) {
            signedUrlCache.set(cacheKey, { url: fallbackUrl, expiresAt: now + expirySeconds * 1000 });
            return fallbackUrl;
          }
        }
        return undefined;
      }

      const { data, error } = await storageApi.createSignedUrl(path, expirySeconds);

      if (error || !data?.signedUrl) {
        const errorMsg = error?.message || 'Object not found';
        const isNotFound =
          errorMsg.toLowerCase().includes('not found') ||
          (error as any)?.statusCode === '404' ||
          (error as any)?.status === 404;

        if (isNotFound) {
          markObjectAsMissing(bucket, path);
          logMissingObjectWarning(bucket, path, errorMsg);
        } else {
          console.warn(`[storageImageResolver] Failed to create signed URL for ${bucket}/${path}:`, errorMsg);
        }

        // Never expose private bucket via public URL
        if (bucket !== 'product-originals') {
          return getStoragePublicUrl(bucket, path);
        }
        return undefined;
      }

      let safeSignedUrl = data.signedUrl;
      try {
        safeSignedUrl = encodeURI(decodeURI(data.signedUrl));
      } catch {}
      signedUrlCache.set(cacheKey, {
        url: safeSignedUrl,
        expiresAt: now + expirySeconds * 1000,
      });

      return safeSignedUrl;
    } catch (err: any) {
      const errorMsg = err?.message || String(err);
      if (errorMsg.toLowerCase().includes('not found')) {
        markObjectAsMissing(bucket, path);
        logMissingObjectWarning(bucket, path, errorMsg);
      } else {
        console.warn(`[storageImageResolver] Signed URL exception for ${bucket}/${path}:`, errorMsg);
      }

      if (bucket !== 'product-originals') {
        return getStoragePublicUrl(bucket, path);
      }
      return undefined;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

/**
 * Synchronous lookup for a signed URL from the cache.
 * If object is missing, returns undefined immediately without firing background requests.
 * If not present and not missing, initiates a background fetch for future renders.
 */
export function getCachedSignedUrl(
  bucket: StorageBucket,
  rawPath: string | null | undefined,
  triggerBackgroundFetch = true
): string | undefined {
  if (!rawPath) return undefined;
  const path = cleanStoragePath(rawPath, bucket);
  if (!path) return undefined;

  const lowerPath = path.toLowerCase();
  // 1. Negative cache: if known or detected missing, do not attempt background fetch
  if (isMissingObject(bucket, lowerPath)) {
    return undefined;
  }

  const cacheKey = `${bucket}:${lowerPath}`;
  const cached = signedUrlCache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now() + 60000) {
    return cached.url;
  }

  if (!triggerBackgroundFetch) {
    return cached?.url;
  }

  // If already fetching in background, do not spawn another promise
  if (inFlightRequests.has(cacheKey)) {
    return cached?.url;
  }

  // Trigger background refresh if not cached or nearing expiration
  getStorageSignedUrl(bucket, rawPath).catch(() => {});
  return cached?.url;
}

/**
 * Checks whether a given thumbnail path is known to be missing from the product-thumbs bucket.
 */
export function isKnownMissingThumbnail(thumbPath: string | null | undefined): boolean {
  if (!thumbPath) return false;
  return isMissingObject('product-thumbs', thumbPath);
}

export interface ResolvedProductImages {
  thumbnailUrl?: string;
  originalUrl?: string;
  enhancedUrl?: string;
  /** Primary display URL for listings, cards, and catalog grids */
  primaryDisplayUrl?: string;
  /** High-resolution display URL for product details, zoom viewer, and hero modals */
  highResDisplayUrl?: string;
  /** Whether the original image is missing in storage */
  isMissingOriginal?: boolean;
}

export interface RawProductImageRecord {
  id?: string;
  product_id?: string;
  original_path?: string | null;
  enhanced_path?: string | null;
  thumb_path?: string | null;
  is_primary?: boolean | null;
  position?: number | null;
}

/**
 * Resolves URLs for a product image record synchronously:
 * - Public buckets (product-thumbs, product-enhanced) use getStoragePublicUrl.
 * - Private bucket (product-originals) uses cached signed URL, or triggers background signing.
 * - Negative caching ensures missing original images never block product loading or trigger repeated warnings.
 */
export function resolveProductImages(imgRecord: RawProductImageRecord | null | undefined): ResolvedProductImages {
  if (!imgRecord) {
    return {};
  }

  // Enhanced images bucket is PUBLIC
  const enhancedUrl = imgRecord.enhanced_path
    ? (imgRecord.enhanced_path.startsWith('http://') || imgRecord.enhanced_path.startsWith('https://')
        ? imgRecord.enhanced_path
        : getStoragePublicUrl('product-enhanced', imgRecord.enhanced_path))
    : undefined;

  // Thumbs bucket is PUBLIC
  let thumbnailUrl: string | undefined;
  if (imgRecord.thumb_path) {
    if (imgRecord.thumb_path.startsWith('http://') || imgRecord.thumb_path.startsWith('https://')) {
      thumbnailUrl = imgRecord.thumb_path;
    } else if (imgRecord.enhanced_path && imgRecord.thumb_path === imgRecord.enhanced_path) {
      thumbnailUrl = enhancedUrl;
    } else {
      thumbnailUrl = getStoragePublicUrl('product-thumbs', imgRecord.thumb_path);
    }
  }

  // Fallback if thumbnail is known missing or not found
  if (!thumbnailUrl || (isKnownMissingThumbnail(imgRecord.thumb_path) && enhancedUrl)) {
    thumbnailUrl = enhancedUrl || thumbnailUrl;
  }

  // Originals bucket is PRIVATE: retrieve via signed URL cache without background trigger if public thumbnail/enhanced is available
  const hasPublicThumbnail = Boolean(thumbnailUrl || enhancedUrl);
  const isOriginalMissing = isMissingObject('product-originals', imgRecord.original_path);
  const storageApi = supabase.storage.from('product-originals');
  const originalUrl = (imgRecord.original_path && !isOriginalMissing)
    ? (imgRecord.original_path.startsWith('http://') || imgRecord.original_path.startsWith('https://')
        ? imgRecord.original_path
        : getCachedSignedUrl('product-originals', imgRecord.original_path, !hasPublicThumbnail) ||
          (typeof storageApi?.createSignedUrl !== 'function'
            ? getStoragePublicUrl('product-originals', imgRecord.original_path)
            : undefined))
    : undefined;

  // If thumbnail still wasn't resolved, use originalUrl as fallback
  if (!thumbnailUrl && originalUrl) {
    thumbnailUrl = originalUrl;
  }

  const effectiveThumbUrl = thumbnailUrl || enhancedUrl || originalUrl;
  const highResDisplayUrl = originalUrl || enhancedUrl || effectiveThumbUrl;

  return {
    thumbnailUrl: effectiveThumbUrl,
    originalUrl,
    enhancedUrl,
    primaryDisplayUrl: effectiveThumbUrl || enhancedUrl || originalUrl,
    highResDisplayUrl: highResDisplayUrl || enhancedUrl || originalUrl,
    isMissingOriginal: isOriginalMissing,
  };
}

/**
 * Asynchronously resolves product image URLs, ensuring private buckets
 * have freshly verified signed URLs before returning.
 */
export async function resolveProductImagesAsync(
  imgRecord: RawProductImageRecord | null | undefined
): Promise<ResolvedProductImages> {
  if (!imgRecord) return {};

  const enhancedUrl = imgRecord.enhanced_path
    ? (imgRecord.enhanced_path.startsWith('http://') || imgRecord.enhanced_path.startsWith('https://')
        ? imgRecord.enhanced_path
        : getStoragePublicUrl('product-enhanced', imgRecord.enhanced_path))
    : undefined;

  let originalUrl: string | undefined;
  const isOriginalMissing = isMissingObject('product-originals', imgRecord.original_path);
  if (imgRecord.original_path && !isOriginalMissing) {
    if (imgRecord.original_path.startsWith('http://') || imgRecord.original_path.startsWith('https://')) {
      originalUrl = imgRecord.original_path;
    } else {
      originalUrl = await getStorageSignedUrl('product-originals', imgRecord.original_path);
      if (!originalUrl && typeof supabase.storage.from('product-originals')?.createSignedUrl !== 'function') {
        originalUrl = getStoragePublicUrl('product-originals', imgRecord.original_path);
      }
    }
  }

  let thumbnailUrl: string | undefined;
  if (imgRecord.thumb_path) {
    if (imgRecord.thumb_path.startsWith('http://') || imgRecord.thumb_path.startsWith('https://')) {
      thumbnailUrl = imgRecord.thumb_path;
    } else if (imgRecord.enhanced_path && imgRecord.thumb_path === imgRecord.enhanced_path) {
      thumbnailUrl = enhancedUrl;
    } else if (imgRecord.original_path && imgRecord.thumb_path === imgRecord.original_path) {
      thumbnailUrl = originalUrl || enhancedUrl;
    } else {
      thumbnailUrl = getStoragePublicUrl('product-thumbs', imgRecord.thumb_path);
    }
  }

  // Fallback if thumbnail is known missing or not found
  if (!thumbnailUrl || (isKnownMissingThumbnail(imgRecord.thumb_path) && (enhancedUrl || originalUrl))) {
    thumbnailUrl = enhancedUrl || originalUrl || thumbnailUrl;
  }

  const effectiveThumbUrl = thumbnailUrl || enhancedUrl || originalUrl;
  const highResDisplayUrl = originalUrl || enhancedUrl || effectiveThumbUrl;

  return {
    thumbnailUrl: effectiveThumbUrl,
    originalUrl,
    enhancedUrl,
    primaryDisplayUrl: effectiveThumbUrl || enhancedUrl || originalUrl,
    highResDisplayUrl: highResDisplayUrl || enhancedUrl || originalUrl,
    isMissingOriginal: isOriginalMissing,
  };
}
