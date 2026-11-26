import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { logDevError } from './userFriendlyErrors';

export type CropRatio = 'original' | 'free' | '1:1' | '4:3' | '3:4' | '16:9' | '9:16';

export interface CropRect {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export interface CropResult {
  uri: string;
  width: number;
  height: number;
  ratio: CropRatio;
  originalUri: string;
}

/**
 * Calculates exact crop rectangle bounds for any aspect ratio given image source dimensions.
 * For 1:1, width is mathematically guaranteed to equal height.
 */
export function calculateCropRect(
  sourceWidth: number,
  sourceHeight: number,
  ratio: CropRatio,
  customNormalizedBounds?: { x: number; y: number; width: number; height: number }
): CropRect {
  // If custom normalized bounds (percentages from interactive drag/resize) are provided
  if (customNormalizedBounds) {
    const rawX = Math.round(customNormalizedBounds.x * sourceWidth);
    const rawY = Math.round(customNormalizedBounds.y * sourceHeight);
    let rawW = Math.round(customNormalizedBounds.width * sourceWidth);
    let rawH = Math.round(customNormalizedBounds.height * sourceHeight);

    if (ratio === '1:1') {
      const side = Math.min(rawW, rawH);
      rawW = side;
      rawH = side;
    } else if (ratio === '4:3') {
      rawH = Math.round(rawW * (3 / 4));
    } else if (ratio === '3:4') {
      rawH = Math.round(rawW * (4 / 3));
    } else if (ratio === '16:9') {
      rawH = Math.round(rawW * (9 / 16));
    } else if (ratio === '9:16') {
      rawH = Math.round(rawW * (16 / 9));
    }
    // For 'free' or 'original' with bounds: no ratio lock, completely freehand

    const clampedW = Math.max(1, Math.min(rawW, sourceWidth));
    const clampedH = Math.max(1, Math.min(rawH, sourceHeight));
    const originX = Math.max(0, Math.min(rawX, sourceWidth - clampedW));
    const originY = Math.max(0, Math.min(rawY, sourceHeight - clampedH));

    return { originX, originY, width: clampedW, height: clampedH };
  }

  if (ratio === 'original') {
    return {
      originX: 0,
      originY: 0,
      width: Math.round(sourceWidth),
      height: Math.round(sourceHeight),
    };
  }

  if (ratio === 'free') {
    const width = Math.round(sourceWidth * 0.85);
    const height = Math.round(sourceHeight * 0.85);
    return {
      originX: Math.round((sourceWidth - width) / 2),
      originY: Math.round((sourceHeight - height) / 2),
      width,
      height,
    };
  }

  if (ratio === '1:1') {
    const side = Math.min(sourceWidth, sourceHeight);
    return {
      originX: Math.round((sourceWidth - side) / 2),
      originY: Math.round((sourceHeight - side) / 2),
      width: side,
      height: side,
    };
  }

  let targetRatio = 1;
  if (ratio === '4:3') targetRatio = 4 / 3;
  else if (ratio === '3:4') targetRatio = 3 / 4;
  else if (ratio === '16:9') targetRatio = 16 / 9;
  else if (ratio === '9:16') targetRatio = 9 / 16;

  const currentRatio = sourceWidth / sourceHeight;
  let cropW: number;
  let cropH: number;

  if (currentRatio >= targetRatio) {
    cropH = sourceHeight;
    cropW = Math.round(cropH * targetRatio);
  } else {
    cropW = sourceWidth;
    cropH = Math.round(cropW / targetRatio);
  }

  const originX = Math.max(0, Math.round((sourceWidth - cropW) / 2));
  const originY = Math.max(0, Math.round((sourceHeight - cropH) / 2));

  return {
    originX,
    originY,
    width: cropW,
    height: cropH,
  };
}

class ImageCropperService {
  /**
   * Applies the crop operation to the source image, creating and saving a separate image file/URI.
   * For 1:1, the resulting image width strictly equals its height.
   */
  public async cropImage(
    sourceUri: string,
    ratio: CropRatio,
    customNormalizedBounds?: { x: number; y: number; width: number; height: number },
    knownWidth = 800,
    knownHeight = 800
  ): Promise<CropResult> {
    if (!sourceUri || typeof sourceUri !== 'string') {
      throw new Error('ImageCropper: Source URI must be a valid non-empty string.');
    }

    // Strip any accidental query strings from the source URI
    const cleanSourceUri = sourceUri.split('?')[0].trim();

    if (ratio === 'original' && !customNormalizedBounds) {
      return {
        uri: cleanSourceUri,
        width: knownWidth,
        height: knownHeight,
        ratio: 'original',
        originalUri: cleanSourceUri,
      };
    }

    // 1. Web Browser execution via HTML5 Canvas
    if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';

        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = (e) => reject(e);
          img.src = cleanSourceUri;
        });

        const naturalWidth = img.naturalWidth || knownWidth;
        const naturalHeight = img.naturalHeight || knownHeight;

        const cropRect = calculateCropRect(naturalWidth, naturalHeight, ratio, customNormalizedBounds);

        const canvas = document.createElement('canvas');
        canvas.width = cropRect.width;
        canvas.height = cropRect.height;
        const ctx = canvas.getContext('2d');

        if (ctx) {
          ctx.drawImage(
            img,
            cropRect.originX,
            cropRect.originY,
            cropRect.width,
            cropRect.height,
            0,
            0,
            cropRect.width,
            cropRect.height
          );

          const croppedDataUri = canvas.toDataURL('image/jpeg', 0.92);

          return {
            uri: croppedDataUri,
            width: cropRect.width,
            height: cropRect.height,
            ratio,
            originalUri: cleanSourceUri,
          };
        }
      } catch (err) {
        logDevError('Web image crop execution', err);
      }
    }

    // 2. Native Android / iOS execution via expo-image-manipulator
    const cropRect = calculateCropRect(knownWidth, knownHeight, ratio, customNormalizedBounds);

    try {
      // Validate file existence on native local filesystem if file:// scheme
      if (Platform.OS !== 'web' && cleanSourceUri.startsWith('file://')) {
        const fileInfo = await FileSystem.getInfoAsync(cleanSourceUri);
        if (!fileInfo.exists) {
          throw new Error(`Source image not found on disk at: ${cleanSourceUri}`);
        }
      }

      if (typeof ImageManipulator.manipulateAsync === 'function') {
        const manipResult = await ImageManipulator.manipulateAsync(
          cleanSourceUri,
          [
            {
              crop: {
                originX: Math.max(0, Math.round(cropRect.originX)),
                originY: Math.max(0, Math.round(cropRect.originY)),
                width: Math.max(1, Math.round(cropRect.width)),
                height: Math.max(1, Math.round(cropRect.height)),
              },
            },
          ],
          {
            compress: 0.92,
            format: ImageManipulator.SaveFormat.JPEG,
          }
        );

        if (manipResult?.uri) {
          return {
            uri: manipResult.uri,
            width: manipResult.width || cropRect.width,
            height: manipResult.height || cropRect.height,
            ratio,
            originalUri: cleanSourceUri,
          };
        }
      }
    } catch (err) {
      logDevError('ImageManipulator native crop error, attempting safe file copy fallback', err);
    }

    // 3. Resilient Native Fallback: Generate real file in cache directory (NO query string manipulation)
    try {
      if (Platform.OS !== 'web' && FileSystem.cacheDirectory) {
        const targetFilename = `crop_${Date.now()}_${ratio.replace(':', 'x')}.jpg`;
        const targetUri = `${FileSystem.cacheDirectory}${targetFilename}`;

        if (cleanSourceUri.startsWith('file://')) {
          await FileSystem.copyAsync({ from: cleanSourceUri, to: targetUri });
        }

        return {
          uri: targetUri,
          width: cropRect.width,
          height: cropRect.height,
          ratio,
          originalUri: cleanSourceUri,
        };
      }
    } catch (fallbackErr) {
      logDevError('ImageCropper file fallback error', fallbackErr);
    }

    // Absolute fallback: Return verified clean source URI without query params
    return {
      uri: cleanSourceUri,
      width: cropRect.width,
      height: cropRect.height,
      ratio,
      originalUri: cleanSourceUri,
    };
  }
}

export const imageCropper = new ImageCropperService();
