import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  StyleSheet,
  PanResponder,
  Image,
  Text,
  Platform,
  LayoutChangeEvent,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { COLORS } from '@/theme/colors';
import { CropRatio } from '@/services/imageCropper';
import { speechService } from '@/services/speech';

export interface NormalizedCropBounds {
  x: number; // 0 to 1
  y: number; // 0 to 1
  width: number; // 0 to 1
  height: number; // 0 to 1
}

interface DraggableCropBoxProps {
  imageUri: string;
  aspectRatio: CropRatio;
  normalizedCrop: NormalizedCropBounds;
  onCropChange: (crop: NormalizedCropBounds) => void;
  onCropEnd?: (crop: NormalizedCropBounds) => void;
  naturalWidth?: number;
  naturalHeight?: number;
  style?: StyleProp<ViewStyle>;
}

export const DraggableCropBox: React.FC<DraggableCropBoxProps> = ({
  imageUri,
  aspectRatio,
  normalizedCrop,
  onCropChange,
  onCropEnd,
  naturalWidth: propNatW,
  naturalHeight: propNatH,
  style,
}) => {
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number }>({
    width: propNatW || 800,
    height: propNatH || 800,
  });

  // Keep latest crop in a ref for synchronous gesture updates
  const cropRef = useRef<NormalizedCropBounds>(normalizedCrop);
  cropRef.current = normalizedCrop;

  const dragStartRef = useRef<{
    crop: NormalizedCropBounds;
    touchX: number;
    touchY: number;
  }>({
    crop: { ...normalizedCrop },
    touchX: 0,
    touchY: 0,
  });

  // Fetch actual natural image dimensions if not provided
  useEffect(() => {
    if (propNatW && propNatH) {
      setNaturalSize({ width: propNatW, height: propNatH });
      return;
    }
    if (imageUri && Platform.OS !== 'web') {
      Image.getSize(
        imageUri,
        (w, h) => {
          if (w > 0 && h > 0) setNaturalSize({ width: w, height: h });
        },
        () => {}
      );
    } else if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const img = new (window as any).Image();
      img.src = imageUri;
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
        }
      };
    }
  }, [imageUri, propNatW, propNatH]);

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setContainerSize({ width, height });
    }
  };

  // Calculate exact letterboxed/pillarboxed active image frame inside the container
  const imageFrame = useMemo(() => {
    if (containerSize.width === 0 || containerSize.height === 0) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }

    const imgAspect = (naturalSize.width || 1) / (naturalSize.height || 1);
    const containerAspect = containerSize.width / containerSize.height;

    let width = containerSize.width;
    let height = containerSize.height;
    let x = 0;
    let y = 0;

    if (imgAspect > containerAspect) {
      // Letterbox (top & bottom bars)
      width = containerSize.width;
      height = width / imgAspect;
      y = (containerSize.height - height) / 2;
    } else {
      // Pillarbox (left & right bars)
      height = containerSize.height;
      width = height * imgAspect;
      x = (containerSize.width - width) / 2;
    }

    return { x, y, width, height };
  }, [containerSize, naturalSize]);

  // Convert normalized crop [0..1] to active image pixel coordinates
  const pixelCrop = useMemo(() => {
    const { x: fx, y: fy, width: fw, height: fh } = imageFrame;
    if (fw === 0 || fh === 0) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }
    return {
      x: fx + normalizedCrop.x * fw,
      y: fy + normalizedCrop.y * fh,
      width: Math.max(20, normalizedCrop.width * fw),
      height: Math.max(20, normalizedCrop.height * fh),
    };
  }, [imageFrame, normalizedCrop]);

  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

  // Helper to commit changes
  const updateCrop = (newCrop: NormalizedCropBounds, isFinal = false) => {
    const clampedCrop: NormalizedCropBounds = {
      x: clamp(newCrop.x, 0, 1 - newCrop.width),
      y: clamp(newCrop.y, 0, 1 - newCrop.height),
      width: clamp(newCrop.width, 0.1, 1),
      height: clamp(newCrop.height, 0.1, 1),
    };
    onCropChange(clampedCrop);
    if (isFinal && onCropEnd) {
      onCropEnd(clampedCrop);
    }
  };

  // Center PanResponder: Reposition the crop frame
  const movePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 2 || Math.abs(gesture.dy) > 2,
        onPanResponderGrant: (evt) => {
          speechService.triggerHaptic('light');
          dragStartRef.current = {
            crop: { ...cropRef.current },
            touchX: evt.nativeEvent.pageX,
            touchY: evt.nativeEvent.pageY,
          };
        },
        onPanResponderMove: (_, gesture) => {
          const { width: fw, height: fh } = imageFrame;
          if (fw <= 0 || fh <= 0) return;

          const deltaNormX = gesture.dx / fw;
          const deltaNormY = gesture.dy / fh;

          const start = dragStartRef.current.crop;
          const newX = clamp(start.x + deltaNormX, 0, 1 - start.width);
          const newY = clamp(start.y + deltaNormY, 0, 1 - start.height);

          updateCrop({
            x: newX,
            y: newY,
            width: start.width,
            height: start.height,
          });
        },
        onPanResponderRelease: () => {
          speechService.triggerHaptic('light');
          updateCrop(cropRef.current, true);
        },
      }),
    [imageFrame]
  );

  // Helper for corner resizing with optional ratio locking
  const createCornerPanResponder = (corner: 'tl' | 'tr' | 'bl' | 'br') =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 1 || Math.abs(gesture.dy) > 1,
      onPanResponderGrant: (evt) => {
        speechService.triggerHaptic('light');
        dragStartRef.current = {
          crop: { ...cropRef.current },
          touchX: evt.nativeEvent.pageX,
          touchY: evt.nativeEvent.pageY,
        };
      },
      onPanResponderMove: (_, gesture) => {
        const { width: fw, height: fh } = imageFrame;
        if (fw <= 0 || fh <= 0) return;

        const deltaNormX = gesture.dx / fw;
        const deltaNormY = gesture.dy / fh;
        const start = dragStartRef.current.crop;

        let newX = start.x;
        let newY = start.y;
        let newW = start.width;
        let newH = start.height;

        const minW = 0.12;
        const minH = 0.12;

        if (corner === 'tl') {
          // Adjust left & top
          const targetW = clamp(start.width - deltaNormX, minW, start.x + start.width);
          const targetH = clamp(start.height - deltaNormY, minH, start.y + start.height);
          newX = start.x + (start.width - targetW);
          newY = start.y + (start.height - targetH);
          newW = targetW;
          newH = targetH;
        } else if (corner === 'tr') {
          // Adjust right & top
          const targetW = clamp(start.width + deltaNormX, minW, 1 - start.x);
          const targetH = clamp(start.height - deltaNormY, minH, start.y + start.height);
          newY = start.y + (start.height - targetH);
          newW = targetW;
          newH = targetH;
        } else if (corner === 'bl') {
          // Adjust left & bottom
          const targetW = clamp(start.width - deltaNormX, minW, start.x + start.width);
          const targetH = clamp(start.height + deltaNormY, minH, 1 - start.y);
          newX = start.x + (start.width - targetW);
          newW = targetW;
          newH = targetH;
        } else if (corner === 'br') {
          // Adjust right & bottom
          newW = clamp(start.width + deltaNormX, minW, 1 - start.x);
          newH = clamp(start.height + deltaNormY, minH, 1 - start.y);
        }

        // Apply aspect ratio constraints if a fixed ratio is selected
        if (aspectRatio === '1:1') {
          // Lock to square in active pixel terms
          const pixelW = newW * fw;
          const pixelH = newH * fh;
          const side = Math.min(pixelW, pixelH);
          newW = side / fw;
          newH = side / fh;
        } else if (aspectRatio === '4:3') {
          newH = (newW * fw * 0.75) / fh;
        } else if (aspectRatio === '3:4') {
          newH = (newW * fw * (4 / 3)) / fh;
        } else if (aspectRatio === '16:9') {
          newH = (newW * fw * (9 / 16)) / fh;
        } else if (aspectRatio === '9:16') {
          newH = (newW * fw * (16 / 9)) / fh;
        }
        // If aspectRatio === 'free': width and height move 100% freehand!

        // Final sanity clamping
        newW = clamp(newW, minW, 1 - newX);
        newH = clamp(newH, minH, 1 - newY);

        updateCrop({
          x: newX,
          y: newY,
          width: newW,
          height: newH,
        });
      },
      onPanResponderRelease: () => {
        speechService.triggerHaptic('light');
        updateCrop(cropRef.current, true);
      },
    });

  const tlResponder = useMemo(() => createCornerPanResponder('tl'), [imageFrame, aspectRatio]);
  const trResponder = useMemo(() => createCornerPanResponder('tr'), [imageFrame, aspectRatio]);
  const blResponder = useMemo(() => createCornerPanResponder('bl'), [imageFrame, aspectRatio]);
  const brResponder = useMemo(() => createCornerPanResponder('br'), [imageFrame, aspectRatio]);

  const livePixelW = Math.round((naturalSize.width || 800) * normalizedCrop.width);
  const livePixelH = Math.round((naturalSize.height || 800) * normalizedCrop.height);

  return (
    <View style={[styles.container, style]} onLayout={handleContainerLayout}>
      {/* Background Image */}
      <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFillObject} resizeMode="contain" />

      {imageFrame.width > 0 && (
        <>
          {/* Dimmed Out-of-Crop Overlays */}
          {/* Top mask */}
          <View
            style={[
              styles.mask,
              {
                top: 0,
                left: 0,
                right: 0,
                height: pixelCrop.y,
              },
            ]}
          />
          {/* Bottom mask */}
          <View
            style={[
              styles.mask,
              {
                top: pixelCrop.y + pixelCrop.height,
                left: 0,
                right: 0,
                bottom: 0,
              },
            ]}
          />
          {/* Left mask */}
          <View
            style={[
              styles.mask,
              {
                top: pixelCrop.y,
                left: 0,
                width: pixelCrop.x,
                height: pixelCrop.height,
              },
            ]}
          />
          {/* Right mask */}
          <View
            style={[
              styles.mask,
              {
                top: pixelCrop.y,
                left: pixelCrop.x + pixelCrop.width,
                right: 0,
                height: pixelCrop.height,
              },
            ]}
          />

          {/* Draggable & Resizable Active Crop Frame */}
          <View
            style={[
              styles.cropFrame,
              {
                left: pixelCrop.x,
                top: pixelCrop.y,
                width: pixelCrop.width,
                height: pixelCrop.height,
              },
            ]}
          >
            {/* Center Area PanResponder for Moving/Repositioning Frame */}
            <View style={styles.centerDraggableArea} {...movePanResponder.panHandlers}>
              {/* Rule-of-Thirds Grid */}
              <View style={styles.gridRow}>
                <View style={[styles.gridCell, styles.gridBorderRight, styles.gridBorderBottom]} />
                <View style={[styles.gridCell, styles.gridBorderRight, styles.gridBorderBottom]} />
                <View style={[styles.gridCell, styles.gridBorderBottom]} />
              </View>
              <View style={styles.gridRow}>
                <View style={[styles.gridCell, styles.gridBorderRight, styles.gridBorderBottom]} />
                <View style={[styles.gridCell, styles.gridBorderRight, styles.gridBorderBottom]} />
                <View style={[styles.gridCell, styles.gridBorderBottom]} />
              </View>
              <View style={styles.gridRow}>
                <View style={[styles.gridCell, styles.gridBorderRight]} />
                <View style={[styles.gridCell, styles.gridBorderRight]} />
                <View style={styles.gridCell} />
              </View>

              {/* Repositioning Badge */}
              <View style={styles.repositionBadge}>
                <Text style={styles.repositionBadgeText}>✥ Drag Frame to Reposition</Text>
              </View>

              {/* Live Dimensions Watermark */}
              <View style={styles.dimensionTag}>
                <Text style={styles.dimensionTagText}>
                  {aspectRatio === 'free' ? 'FREE' : aspectRatio.toUpperCase()} • {livePixelW} × {livePixelH}px
                </Text>
              </View>
            </View>

            {/* Corner Handles (Large 44x44 Touch Hit Area with Tactile Rings) */}
            {/* Top-Left */}
            <View style={[styles.cornerHandleTouch, styles.cornerTL]} {...tlResponder.panHandlers}>
              <View style={styles.cornerHandleVisual} />
            </View>

            {/* Top-Right */}
            <View style={[styles.cornerHandleTouch, styles.cornerTR]} {...trResponder.panHandlers}>
              <View style={styles.cornerHandleVisual} />
            </View>

            {/* Bottom-Left */}
            <View style={[styles.cornerHandleTouch, styles.cornerBL]} {...blResponder.panHandlers}>
              <View style={styles.cornerHandleVisual} />
            </View>

            {/* Bottom-Right */}
            <View style={[styles.cornerHandleTouch, styles.cornerBR]} {...brResponder.panHandlers}>
              <View style={styles.cornerHandleVisual} />
            </View>
          </View>
        </>
      )}
    </View>
  );
};

const HANDLE_TOUCH_SIZE = 44;
const HANDLE_VISUAL_SIZE = 22;

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 260,
    backgroundColor: '#1A1816',
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  mask: {
    position: 'absolute',
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  cropFrame: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#C05621', // Artifex terracotta
    borderStyle: 'solid',
    backgroundColor: 'transparent',
    overflow: 'visible',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 4,
  },
  centerDraggableArea: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridRow: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
  },
  gridCell: {
    flex: 1,
  },
  gridBorderRight: {
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.35)',
    borderStyle: 'dashed',
  },
  gridBorderBottom: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.35)',
    borderStyle: 'dashed',
  },
  repositionBadge: {
    position: 'absolute',
    backgroundColor: 'rgba(26, 24, 22, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(192, 86, 33, 0.6)',
  },
  repositionBadgeText: {
    color: '#FFFDF9',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  dimensionTag: {
    position: 'absolute',
    bottom: 6,
    backgroundColor: 'rgba(192, 86, 33, 0.88)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  dimensionTagText: {
    color: '#FFFDF9',
    fontSize: 10,
    fontWeight: '700',
  },
  cornerHandleTouch: {
    position: 'absolute',
    width: HANDLE_TOUCH_SIZE,
    height: HANDLE_TOUCH_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  cornerHandleVisual: {
    width: HANDLE_VISUAL_SIZE,
    height: HANDLE_VISUAL_SIZE,
    borderRadius: HANDLE_VISUAL_SIZE / 2,
    backgroundColor: '#FFFDF9',
    borderWidth: 3.5,
    borderColor: '#C05621',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 3,
    elevation: 6,
  },
  cornerTL: {
    top: -HANDLE_TOUCH_SIZE / 2,
    left: -HANDLE_TOUCH_SIZE / 2,
  },
  cornerTR: {
    top: -HANDLE_TOUCH_SIZE / 2,
    right: -HANDLE_TOUCH_SIZE / 2,
  },
  cornerBL: {
    bottom: -HANDLE_TOUCH_SIZE / 2,
    left: -HANDLE_TOUCH_SIZE / 2,
  },
  cornerBR: {
    bottom: -HANDLE_TOUCH_SIZE / 2,
    right: -HANDLE_TOUCH_SIZE / 2,
  },
});
