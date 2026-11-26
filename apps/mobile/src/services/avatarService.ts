import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';
import { useAuthStore } from '@/stores/authStore';
import { cleanStoragePath } from './storageImageResolver';
import { readUriAsBinary, uploadBinaryToStorage } from './binaryFileReader';

export interface PickResult {
  canceled: boolean;
  uri?: string;
  error?: string;
}

export interface UploadAvatarResult {
  success: boolean;
  avatarUrl?: string;
  error?: string;
}

/**
 * Avatar Management Service
 * Provides centralized, rock-solid handling of:
 * 1. Image picking from gallery
 * 2. Camera photo capture
 * 3. Supabase Storage upload into public 'avatars' bucket
 * 4. Database persistence and state synchronization
 * 5. Reverting to default avatar on removal
 */
export const avatarService = {
  /**
   * Select a photo from the device photo library.
   */
  async pickFromGallery(): Promise<PickResult> {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        return {
          canceled: true,
          error: 'Permission to access gallery was denied.',
        };
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return { canceled: true };
      }

      return {
        canceled: false,
        uri: result.assets[0].uri,
      };
    } catch (err: any) {
      console.warn('[avatarService] Gallery picker error:', err);
      return {
        canceled: true,
        error: err?.message || 'Failed to pick photo from gallery.',
      };
    }
  },

  /**
   * Capture a new photo using device camera.
   */
  async takePhoto(): Promise<PickResult> {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        return {
          canceled: true,
          error: 'Permission to access camera was denied.',
        };
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return { canceled: true };
      }

      return {
        canceled: false,
        uri: result.assets[0].uri,
      };
    } catch (err: any) {
      console.warn('[avatarService] Camera error:', err);
      return {
        canceled: true,
        error: err?.message || 'Failed to launch camera.',
      };
    }
  },

  /**
   * Upload an avatar to Supabase Storage and synchronize profiles table & authStore.
   */
  async uploadAndSaveAvatar(userId: string, imageUri: string): Promise<UploadAvatarResult> {
    const isGuest = useAuthStore.getState().isGuest;

    // In Guest Demo Mode: update in-memory store directly without remote storage writes
    if (isGuest || !userId || userId.startsWith('guest-')) {
      await useAuthStore.getState().updateProfile({ avatar_url: imageUri });
      return { success: true, avatarUrl: imageUri };
    }

    try {
      // 1. Read binary ArrayBuffer without React Native blob crash
      const { data: binaryData, contentType } = await readUriAsBinary(imageUri);

      const isPng = contentType.includes('png') || imageUri.toLowerCase().endsWith('.png');
      const ext = isPng ? 'png' : 'jpg';
      const storagePath = `${userId}/avatar_${Date.now()}.${ext}`;

      // 2. Upload to Supabase Storage 'avatars' bucket
      let targetBucket = 'avatars';
      let uploadPath = storagePath;

      let { error: uploadError } = await uploadBinaryToStorage(
        'avatars',
        uploadPath,
        binaryData,
        contentType,
        { upsert: true, cacheControl: '3600' }
      );

      // Fallback to 'artifex-media' bucket under avatars/ folder if 'avatars' bucket is restricted
      if (uploadError) {
        console.warn('[avatarService] Primary avatars bucket upload failed, attempting artifex-media fallback:', uploadError.message);
        targetBucket = 'artifex-media';
        uploadPath = `avatars/${userId}/avatar_${Date.now()}.${ext}`;

        const fallbackRes = await uploadBinaryToStorage(
          'artifex-media',
          uploadPath,
          binaryData,
          contentType,
          { upsert: true }
        );

        if (fallbackRes.error) {
          throw new Error(fallbackRes.error.message || uploadError.message);
        }
      }

      // 3. Retrieve public URL
      const { data: pubData } = supabase.storage
        .from(targetBucket)
        .getPublicUrl(uploadPath);

      const publicUrl = pubData?.publicUrl || imageUri;

      // 4. Update profiles table and Zustand AuthStore
      const updateRes = await useAuthStore.getState().updateProfile({
        avatar_url: publicUrl,
      });

      if (!updateRes.success) {
        throw new Error(updateRes.error || 'Failed to save avatar URL to profile.');
      }

      return {
        success: true,
        avatarUrl: publicUrl,
      };
    } catch (err: any) {
      console.error('[avatarService] uploadAndSaveAvatar failed:', err);
      return {
        success: false,
        error: err?.message || 'Failed to upload profile photo.',
      };
    }
  },

  /**
   * Remove profile photo and revert to clean default silhouette / monogram.
   */
  async removeAvatar(userId: string, currentAvatarUrl?: string | null): Promise<{ success: boolean; error?: string }> {
    const isGuest = useAuthStore.getState().isGuest;

    if (isGuest || !userId || userId.startsWith('guest-')) {
      await useAuthStore.getState().updateProfile({ avatar_url: null });
      return { success: true };
    }

    try {
      // 1. Update database record to null
      const updateRes = await useAuthStore.getState().updateProfile({
        avatar_url: null,
      });

      if (!updateRes.success) {
        throw new Error(updateRes.error || 'Failed to remove avatar from database.');
      }

      // 2. Best-effort storage cleanup
      if (currentAvatarUrl) {
        const cleanPath = cleanStoragePath(currentAvatarUrl, 'avatars');
        if (cleanPath && cleanPath.startsWith(userId)) {
          supabase.storage.from('avatars').remove([cleanPath]).catch(() => {});
        }
      }

      return { success: true };
    } catch (err: any) {
      console.error('[avatarService] removeAvatar failed:', err);
      return {
        success: false,
        error: err?.message || 'Failed to remove profile photo.',
      };
    }
  },
};
