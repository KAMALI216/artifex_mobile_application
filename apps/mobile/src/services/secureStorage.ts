import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Sensitive Credential & Authentication Token Storage.
 * File: apps/mobile/src/services/secureStorage.ts
 *
 * Exclusively reserved for sensitive cryptographic tokens:
 * - Supabase session access & refresh tokens (via ExpoSecureStoreAdapter)
 * - Critical user authentication secrets
 *
 * For non-sensitive large payloads (product drafts, outbox queues, offline caches),
 * use `appStorage.ts` to prevent Android EncryptedSharedPreferences 2048-byte limit warnings.
 */

// Safe byte limit per chunk to strictly avoid Android KeyStore / SharedPreferences 2048-byte warning.
// We use 900 bytes to provide a large safety margin even for multi-byte Unicode strings.
const SAFE_CHUNK_BYTES = 900;

function getUtf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // High surrogate: 4-byte character
      bytes += 4;
      i++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Splits a string into substrings where each substring's UTF-8 byte length is <= maxBytes.
 */
function chunkByBytes(value: string, maxBytes: number): string[] {
  const chunks: string[] = [];
  let currentChunk = '';
  let currentBytes = 0;

  for (let i = 0; i < value.length; i++) {
    let charBytes = 1;
    let char = value[i];
    const code = value.charCodeAt(i);

    if (code <= 0x7f) {
      charBytes = 1;
    } else if (code <= 0x7ff) {
      charBytes = 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      charBytes = 4;
      char = value.slice(i, i + 2);
      i++;
    } else {
      charBytes = 3;
    }

    if (currentBytes + charBytes > maxBytes && currentChunk.length > 0) {
      chunks.push(currentChunk);
      currentChunk = char;
      currentBytes = charBytes;
    } else {
      currentChunk += char;
      currentBytes += charBytes;
    }
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  return chunks;
}

export const secureStorage = {
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(key, value);
        } catch {
          // Ignore
        }
      }
      return;
    }

    try {
      const totalBytes = getUtf8ByteLength(value);

      if (totalBytes <= SAFE_CHUNK_BYTES) {
        await SecureStore.setItemAsync(key, value);
        await SecureStore.deleteItemAsync(`${key}_chunks`).catch(() => { });
        return;
      }

      // Payload exceeds safe byte limit: safely chunk across multiple indexed keys
      const chunks = chunkByBytes(value, SAFE_CHUNK_BYTES);
      for (let i = 0; i < chunks.length; i++) {
        await SecureStore.setItemAsync(`${key}_chunk_${i}`, chunks[i]);
      }
      await SecureStore.setItemAsync(`${key}_chunks`, String(chunks.length));
      await SecureStore.deleteItemAsync(key).catch(() => { });
    } catch (err) {
      console.warn(`[secureStorage] Failed to store key "${key}":`, err);
    }
  },

  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        try {
          return localStorage.getItem(key);
        } catch {
          return null;
        }
      }
      return null;
    }

    try {
      const chunksCountStr = await SecureStore.getItemAsync(`${key}_chunks`).catch(() => null);
      if (chunksCountStr) {
        const count = parseInt(chunksCountStr, 10);
        if (!isNaN(count) && count > 0) {
          const parts: string[] = [];
          for (let i = 0; i < count; i++) {
            const part = await SecureStore.getItemAsync(`${key}_chunk_${i}`);
            if (part) parts.push(part);
          }
          return parts.join('');
        }
      }

      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },

  async deleteItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(key);
        } catch {
          // Ignore
        }
      }
      return;
    }

    try {
      const chunksCountStr = await SecureStore.getItemAsync(`${key}_chunks`).catch(() => null);
      if (chunksCountStr) {
        const count = parseInt(chunksCountStr, 10);
        if (!isNaN(count)) {
          for (let i = 0; i < count; i++) {
            await SecureStore.deleteItemAsync(`${key}_chunk_${i}`).catch(() => { });
          }
        }
        await SecureStore.deleteItemAsync(`${key}_chunks`).catch(() => { });
      }
      await SecureStore.deleteItemAsync(key).catch(() => { });
    } catch {
      // Ignore
    }
  },
};
