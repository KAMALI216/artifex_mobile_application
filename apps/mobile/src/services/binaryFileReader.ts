import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { supabase } from './supabase';
import { logDevError } from './userFriendlyErrors';

export interface BinaryFileResult {
  data: ArrayBuffer;
  contentType: string;
  sizeBytes: number;
}

/**
 * Robust Base64 string to Uint8Array decoder.
 * Supports standard Base64, URL-safe Base64, and raw binary string conversions
 * across Hermes, JSC, V8, and Web runtimes without crashing on missing atob.
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  // Clean potential whitespace or data-URI prefix if present
  let clean = base64.trim();
  const commaIdx = clean.indexOf(',');
  if (commaIdx !== -1 && clean.slice(0, commaIdx).includes('base64')) {
    clean = clean.slice(commaIdx + 1);
  }

  // Normalize URL-safe base64 to standard base64
  clean = clean.replace(/-/g, '+').replace(/_/g, '/');
  while (clean.length % 4 !== 0) {
    clean += '=';
  }

  if (typeof atob === 'function') {
    try {
      const binaryStr = atob(clean);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      return bytes;
    } catch {
      // Fall through to manual lookup table decoder
    }
  }

  // Lookup table decoder fallback
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }

  let bufferLength = clean.length * 0.75;
  if (clean.endsWith('==')) bufferLength -= 2;
  else if (clean.endsWith('=')) bufferLength -= 1;

  const bytes = new Uint8Array(bufferLength);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const encoded1 = lookup[clean.charCodeAt(i)];
    const encoded2 = lookup[clean.charCodeAt(i + 1)];
    const encoded3 = lookup[clean.charCodeAt(i + 2)];
    const encoded4 = lookup[clean.charCodeAt(i + 3)];

    bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
    if (clean[i + 2] !== '=') {
      bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
    }
    if (clean[i + 3] !== '=') {
      bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
    }
  }

  return bytes;
}

/**
 * Determines MIME content-type from file URI extension or data URL scheme.
 */
export function getMimeTypeFromUri(uri: string): string {
  if (!uri) return 'image/jpeg';

  const cleanUri = uri.split('?')[0].toLowerCase();

  if (cleanUri.startsWith('data:')) {
    const match = cleanUri.match(/^data:([^;,]+)/);
    if (match?.[1]) return match[1];
  }

  if (cleanUri.endsWith('.png')) return 'image/png';
  if (cleanUri.endsWith('.webp')) return 'image/webp';
  if (cleanUri.endsWith('.gif')) return 'image/gif';
  if (cleanUri.endsWith('.svg')) return 'image/svg+xml';
  if (cleanUri.endsWith('.heic') || cleanUri.endsWith('.heif')) return 'image/heic';
  if (cleanUri.endsWith('.wav')) return 'audio/wav';
  if (cleanUri.endsWith('.m4a')) return 'audio/m4a';
  if (cleanUri.endsWith('.mp3')) return 'audio/mpeg';
  if (cleanUri.endsWith('.aac')) return 'audio/aac';
  if (cleanUri.endsWith('.pdf')) return 'application/pdf';

  return 'image/jpeg';
}

/**
 * Reads any local file URI, data URI, or web resource into an ArrayBuffer
 * and determines its MIME type.
 *
 * This completely avoids the React Native `fetch(uri).blob()` issue where
 * `@supabase/storage-js` throws `TypeError: body.has is not a function`.
 */
export async function readUriAsBinary(uri: string): Promise<BinaryFileResult> {
  if (!uri || typeof uri !== 'string' || !uri.trim()) {
    throw new Error('readUriAsBinary: Provided URI is empty or invalid.');
  }

  const trimmedUri = uri.trim();
  const contentType = getMimeTypeFromUri(trimmedUri);

  // 1. Web environment execution
  if (Platform.OS === 'web') {
    try {
      if (trimmedUri.startsWith('data:')) {
        const bytes = base64ToUint8Array(trimmedUri);
        return {
          data: bytes.buffer as ArrayBuffer,
          contentType,
          sizeBytes: bytes.byteLength,
        };
      }

      const response = await fetch(trimmedUri);
      if (!response.ok) {
        throw new Error(`Failed to fetch web URI (${response.status}): ${response.statusText}`);
      }
      const buffer = await response.arrayBuffer();
      return {
        data: buffer,
        contentType,
        sizeBytes: buffer.byteLength,
      };
    } catch (err) {
      logDevError('Web binary fetch error', err);
      throw new Error(`Web binary read failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 2. Data URI on Native
  if (trimmedUri.startsWith('data:')) {
    try {
      const bytes = base64ToUint8Array(trimmedUri);
      return {
        data: bytes.buffer as ArrayBuffer,
        contentType,
        sizeBytes: bytes.byteLength,
      };
    } catch (err) {
      logDevError('Data URI parse error', err);
      throw new Error('Failed to parse base64 data URI.');
    }
  }

  // 3. Local filesystem URI on Native (file://, content://, cache, etc.)
  try {
    // Strip query parameters from local file path if present
    const cleanPath = trimmedUri.split('?')[0];

    // Verify file existence when supported
    if (cleanPath.startsWith('file://')) {
      const info = await FileSystem.getInfoAsync(cleanPath);
      if (!info.exists) {
        throw new Error(`File does not exist at local path: ${cleanPath}`);
      }
    }

    const base64 = await FileSystem.readAsStringAsync(cleanPath, {
      encoding: FileSystem.EncodingType.Base64,
    });

    if (!base64 || base64.length === 0) {
      throw new Error(`Empty file read from: ${cleanPath}`);
    }

    const uint8 = base64ToUint8Array(base64);

    return {
      data: uint8.buffer as ArrayBuffer,
      contentType,
      sizeBytes: uint8.byteLength,
    };
  } catch (fsErr) {
    logDevError('FileSystem read error', fsErr);
    throw new Error(
      `Could not read local file binary: ${fsErr instanceof Error ? fsErr.message : String(fsErr)}`
    );
  }
}

/**
 * Standardized Supabase Storage binary uploader.
 * Uploads ArrayBuffer directly, bypassing the React Native Blob incompatibility.
 */
export async function uploadBinaryToStorage(
  bucket: string,
  path: string,
  data: ArrayBuffer,
  contentType: string,
  options: { upsert?: boolean; cacheControl?: string } = {}
): Promise<{ path: string | null; error: Error | null }> {
  try {
    const { data: uploadData, error } = await supabase.storage.from(bucket).upload(path, data, {
      contentType,
      upsert: options.upsert ?? true,
      cacheControl: options.cacheControl ?? '3600',
    });

    if (error) {
      logDevError(`Storage upload error (${bucket}/${path})`, error);
      return { path: null, error: new Error(error.message) };
    }

    return { path: uploadData?.path || path, error: null };
  } catch (err) {
    const errorObj = err instanceof Error ? err : new Error(String(err));
    logDevError(`Unexpected storage upload exception (${bucket}/${path})`, errorObj);
    return { path: null, error: errorObj };
  }
}
