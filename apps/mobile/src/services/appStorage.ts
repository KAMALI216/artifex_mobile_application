import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';

/**
 * Durable, non-sensitive local storage for larger data payloads such as:
 * - Product drafts (photos, multi-lingual titles/descriptions, audio metadata)
 * - Offline outbox action queues
 * - Temporary application state and caches
 *
 * Prevents storing non-sensitive large payloads (>2048 bytes) in Android EncryptedSharedPreferences / SecureStore.
 * Native: persisted via expo-file-system (sandbox documents directory).
 * Web: persisted via standard localStorage.
 */
function sanitizeFileName(key: string): string {
  return key.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getFilePath(key: string): string {
  const dir = FileSystem.documentDirectory || '';
  return `${dir}artifex_app_${sanitizeFileName(key)}.json`;
}

export const appStorage = {
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(key, value);
        } catch {
          // Ignore web quota errors gracefully
        }
      }
      return;
    }

    try {
      const path = getFilePath(key);
      await FileSystem.writeAsStringAsync(path, value, {
        encoding: FileSystem.EncodingType.UTF8,
      });
    } catch (err) {
      console.warn(`[appStorage] Failed to write key "${key}":`, err);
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
      const path = getFilePath(key);
      const info = await FileSystem.getInfoAsync(path);
      if (!info.exists) {
        return null;
      }
      return await FileSystem.readAsStringAsync(path, {
        encoding: FileSystem.EncodingType.UTF8,
      });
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
      const path = getFilePath(key);
      const info = await FileSystem.getInfoAsync(path);
      if (info.exists) {
        await FileSystem.deleteAsync(path, { idempotent: true });
      }
    } catch {
      // Ignore
    }
  },
};
