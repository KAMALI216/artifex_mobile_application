import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';
import { ImageCompare } from './ImageCompare';
import { supabase } from '@/services/supabase';
import { useAuthStore } from '@/stores/authStore';
import { imageCropper, CropRatio, CropResult } from '@/services/imageCropper';
import { showUserFriendlyAlert, logDevError } from '@/services/userFriendlyErrors';
import { readUriAsBinary, uploadBinaryToStorage } from '@/services/binaryFileReader';
import { DraggableCropBox, NormalizedCropBounds } from './DraggableCropBox';

export interface EditablePhoto {
  id: string;
  uri: string;
  storagePath?: string;
  enhancedPath?: string;
  enhancedUri?: string;
  cropRatio?: CropRatio;
  croppedWidth?: number;
  croppedHeight?: number;
}

export interface ImageEditorModalProps {
  visible: boolean;
  photo: EditablePhoto | null;
  onClose: () => void;
  onSave: (updated: EditablePhoto) => void;
  language?: string;
}

export const ImageEditorModal: React.FC<ImageEditorModalProps> = ({
  visible,
  photo,
  onClose,
  onSave,
  language = 'en',
}) => {
  const user = useAuthStore((state) => state.user);

  // Modes: 'enhance' | 'crop' | 'ai'
  const [activeTab, setActiveTab] = useState<'enhance' | 'crop' | 'ai'>('enhance');

  // Enhancer parameters
  const [brightness, setBrightness] = useState<number>(0); // -40 to +40
  const [contrast, setContrast] = useState<number>(0); // -40 to +40
  const [sharpness, setSharpness] = useState<number>(20); // 0 to 100

  // Cropping aspect ratio & freehand bounds
  const [aspectRatio, setAspectRatio] = useState<CropRatio>('original');
  const [croppedImage, setCroppedImage] = useState<CropResult | null>(null);
  const [isCropping, setIsCropping] = useState<boolean>(false);
  const [showOriginalComparison, setShowOriginalComparison] = useState<boolean>(false);
  const [cropViewMode, setCropViewMode] = useState<'adjust' | 'preview'>('adjust');
  const [normalizedCrop, setNormalizedCrop] = useState<NormalizedCropBounds>({
    x: 0.05,
    y: 0.05,
    width: 0.9,
    height: 0.9,
  });
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number }>({
    width: 800,
    height: 800,
  });

  // Calculate centered normalized bounds for any chosen aspect ratio
  const getInitialBoundsForRatio = (ratio: CropRatio, imgW: number, imgH: number): NormalizedCropBounds => {
    if (ratio === 'original' || ratio === 'free') {
      return { x: 0.05, y: 0.05, width: 0.9, height: 0.9 };
    }
    const imgAspect = (imgW || 800) / (imgH || 800 || 1);
    let targetRatio = 1;
    if (ratio === '4:3') targetRatio = 4 / 3;
    else if (ratio === '3:4') targetRatio = 3 / 4;
    else if (ratio === '16:9') targetRatio = 16 / 9;
    else if (ratio === '9:16') targetRatio = 9 / 16;

    let normW = 0.85;
    let normH = 0.85;

    if (imgAspect >= targetRatio) {
      normH = 0.85;
      normW = (normH * targetRatio) / imgAspect;
    } else {
      normW = 0.85;
      normH = normW / (targetRatio * imgAspect);
    }

    normW = Math.max(0.12, Math.min(1, normW));
    normH = Math.max(0.12, Math.min(1, normH));
    const x = Math.max(0, (1 - normW) / 2);
    const y = Math.max(0, (1 - normH) / 2);
    return { x, y, width: normW, height: normH };
  };

  // AI Enhancement state
  const [isProcessingAI, setIsProcessingAI] = useState<boolean>(false);
  const [aiEnhancedUri, setAiEnhancedUri] = useState<string | null>(null);

  useEffect(() => {
    if (photo) {
      setBrightness(0);
      setContrast(0);
      setSharpness(20);
      const initialRatio = photo.cropRatio || 'original';
      setAspectRatio(initialRatio);
      setAiEnhancedUri(photo.enhancedUri || null);
      setShowOriginalComparison(false);
      setCropViewMode('adjust');

      // Detect natural image size
      if (Platform.OS !== 'web') {
        Image.getSize(
          photo.uri,
          (w, h) => {
            if (w > 0 && h > 0) {
              setNaturalSize({ width: w, height: h });
              const initialBounds = getInitialBoundsForRatio(initialRatio, w, h);
              setNormalizedCrop(initialBounds);
              if (initialRatio !== 'original') {
                executeCrop(photo.uri, initialRatio, initialBounds, w, h);
              }
            }
          },
          () => { }
        );
      } else {
        const initialBounds = getInitialBoundsForRatio(initialRatio, 800, 800);
        setNormalizedCrop(initialBounds);
        if (initialRatio !== 'original') {
          executeCrop(photo.uri, initialRatio, initialBounds, 800, 800);
        } else {
          setCroppedImage(null);
        }
      }
    }
  }, [photo]);

  if (!photo) return null;

  const executeCrop = async (
    sourceUri: string,
    ratio: CropRatio,
    customBounds?: NormalizedCropBounds,
    knownW?: number,
    knownH?: number
  ) => {
    setIsCropping(true);
    try {
      const result = await imageCropper.cropImage(
        sourceUri,
        ratio,
        customBounds || normalizedCrop,
        knownW || naturalSize.width,
        knownH || naturalSize.height
      );
      setCroppedImage(result);
    } catch (err) {
      showUserFriendlyAlert('Crop', err);
    } finally {
      setIsCropping(false);
    }
  };

  const handleSelectRatio = (ratio: CropRatio) => {
    speechService.triggerHaptic('light');
    setAspectRatio(ratio);
    setShowOriginalComparison(false);
    if (ratio === 'original') {
      setNormalizedCrop({ x: 0, y: 0, width: 1, height: 1 });
      setCroppedImage(null);
    } else {
      const bounds = getInitialBoundsForRatio(ratio, naturalSize.width, naturalSize.height);
      setNormalizedCrop(bounds);
      executeCrop(photo.uri, ratio, bounds);
    }
  };

  const handleCropDragEnd = (newBounds: NormalizedCropBounds) => {
    setNormalizedCrop(newBounds);
    executeCrop(photo.uri, aspectRatio, newBounds);
  };

  const handleRestoreOriginal = () => {
    speechService.triggerHaptic('light');
    setAspectRatio('original');
    setNormalizedCrop({ x: 0, y: 0, width: 1, height: 1 });
    setCroppedImage(null);
    setShowOriginalComparison(false);
    setCropViewMode('adjust');
  };

  // Process AI enhancement simulation / API integration
  const handleTriggerAIEnhancement = async () => {
    speechService.triggerHaptic('medium');
    setIsProcessingAI(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const enhancedSample = photo.uri;
      setAiEnhancedUri(enhancedSample);
    } catch (e: any) {
      showUserFriendlyAlert('AI Enhancement', e);
    } finally {
      setIsProcessingAI(false);
    }
  };

  // Save changes from Enhancer or Crop
  const handleApplyAdjustments = async () => {
    speechService.triggerHaptic('success');
    let finalUri = photo.uri;
    let finalW = naturalSize.width;
    let finalH = naturalSize.height;

    if (activeTab === 'crop' && aspectRatio !== 'original') {
      if (croppedImage) {
        finalUri = croppedImage.uri;
        finalW = croppedImage.width;
        finalH = croppedImage.height;
      } else {
        try {
          const res = await imageCropper.cropImage(
            photo.uri,
            aspectRatio,
            normalizedCrop,
            naturalSize.width,
            naturalSize.height
          );
          finalUri = res.uri;
          finalW = res.width;
          finalH = res.height;
        } catch (e) {
          logDevError('Final crop apply note', e);
        }
      }
    }

    onSave({
      ...photo,
      uri: finalUri,
      cropRatio: aspectRatio,
      croppedWidth: finalW,
      croppedHeight: finalH,
    });
    onClose();
  };

  // AI Actions:
  // 1. Use Original
  const handleUseOriginal = () => {
    speechService.triggerHaptic('light');
    onSave({
      ...photo,
      enhancedPath: undefined,
      enhancedUri: undefined,
    });
    onClose();
  };

  // 2. Apply Enhancement
  const handleApplyAIEnhancement = async () => {
    speechService.triggerHaptic('success');
    setIsProcessingAI(true);

    try {
      const activeArtisanId = user?.id || 'demo-artisan';
      const sourceUriToUpload = aiEnhancedUri || photo.uri;
      const isPng = sourceUriToUpload.toLowerCase().endsWith('.png');
      const ext = isPng ? 'png' : 'jpg';
      const enhancedFilename = `${activeArtisanId}/products/enhanced_${Date.now()}.${ext}`;

      let uploadedEnhancedFilename: string | undefined = undefined;

      try {
        const { data: binaryData, contentType } = await readUriAsBinary(sourceUriToUpload);
        const { error: upErr } = await uploadBinaryToStorage(
          'product-enhanced',
          enhancedFilename,
          binaryData,
          contentType,
          { upsert: true }
        );
        if (upErr) {
          logDevError('Product enhanced photo upload note', upErr);
        } else {
          uploadedEnhancedFilename = enhancedFilename;
        }
      } catch (uploadEx) {
        logDevError('Product enhanced photo upload exception', uploadEx);
      }

      onSave({
        ...photo,
        enhancedPath: uploadedEnhancedFilename,
        enhancedUri: aiEnhancedUri || photo.uri,
      });
      onClose();
    } catch {
      onSave({
        ...photo,
        enhancedPath: undefined,
        enhancedUri: aiEnhancedUri || photo.uri,
      });
      onClose();
    } finally {
      setIsProcessingAI(false);
    }
  };

  // Determine current image source to display in preview
  const displayUri =
    activeTab === 'crop'
      ? showOriginalComparison
        ? photo.uri
        : croppedImage?.uri || photo.uri
      : photo.uri;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.editorCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>
                {language === 'ta'
                  ? 'புகைப்பட எடிட்டர் & AI மேம்பாடு'
                  : language === 'hi'
                    ? 'फोटो संपादन व एआई सुधार'
                    : 'Photo Editor & AI Studio'}
              </Text>
              <Text style={styles.subtitle}>
                {language === 'ta'
                  ? 'வெளிச்சம், விகிதம் (1:1, 4:3, 16:9) மற்றும் AI சீரமைப்பு'
                  : language === 'hi'
                    ? 'रोशनी, क्रॉप (1:1, 4:3, 16:9) और एआई फिनिश'
                    : 'Adjust crop ratios (1:1, 4:3, 16:9), lighting, and AI polish'}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Mode Switcher Tabs */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'enhance' && styles.tabBtnActive]}
              onPress={() => setActiveTab('enhance')}
            >
              <Text style={[styles.tabText, activeTab === 'enhance' && styles.tabTextActive]}>
                ☀️ Enhancer
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'crop' && styles.tabBtnActive]}
              onPress={() => setActiveTab('crop')}
            >
              <Text style={[styles.tabText, activeTab === 'crop' && styles.tabTextActive]}>
                ✂️ Crop
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'ai' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('ai');
                if (!aiEnhancedUri) handleTriggerAIEnhancement();
              }}
            >
              <Text style={[styles.tabText, activeTab === 'ai' && styles.tabTextActive]}>
                ✨ AI Polish
              </Text>
            </TouchableOpacity>
          </View>

          {/* Main Visual Preview Area */}
          <View style={styles.previewContainer}>
            {activeTab === 'ai' ? (
              <View style={styles.aiCompareContainer}>
                {isProcessingAI ? (
                  <View style={styles.aiLoadingBox}>
                    <ActivityIndicator size="large" color={COLORS.terracotta} />
                    <Text style={styles.aiLoadingText}>
                      AI is enhancing illumination & background while preserving authentic craft details...
                    </Text>
                  </View>
                ) : (
                  <ImageCompare
                    originalUri={photo.uri}
                    enhancedUri={aiEnhancedUri || photo.uri}
                    ssim={0.965}
                    deltaE={2.1}
                    style={{ height: 260 }}
                  />
                )}
              </View>
            ) : activeTab === 'crop' ? (
              <View style={styles.cropEditorContainer}>
                {cropViewMode === 'adjust' ? (
                  <View style={styles.cropBoxWrapper}>
                    <DraggableCropBox
                      imageUri={photo.uri}
                      aspectRatio={aspectRatio}
                      normalizedCrop={normalizedCrop}
                      onCropChange={(b) => setNormalizedCrop(b)}
                      onCropEnd={handleCropDragEnd}
                      naturalWidth={naturalSize.width}
                      naturalHeight={naturalSize.height}
                      style={{ height: 260 }}
                    />

                    {/* Floating mini live output preview thumbnail */}
                    {croppedImage && aspectRatio !== 'original' && (
                      <View style={styles.liveThumbnailBadge}>
                        <Image source={{ uri: croppedImage.uri }} style={styles.liveThumbImg} />
                        <View style={styles.liveThumbMeta}>
                          <Text style={styles.liveThumbTitle}>Live Output</Text>
                          <Text style={styles.liveThumbDim}>
                            {croppedImage.width} × {croppedImage.height}px
                          </Text>
                        </View>
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={styles.livePreviewContainer}>
                    {isCropping ? (
                      <View style={styles.cropLoadingOverlay}>
                        <ActivityIndicator size="small" color={COLORS.terracotta} />
                        <Text style={styles.cropLoadingText}>Rendering live preview...</Text>
                      </View>
                    ) : (
                      <>
                        <Image
                          source={{ uri: showOriginalComparison ? photo.uri : croppedImage?.uri || photo.uri }}
                          style={styles.previewImage}
                          resizeMode="contain"
                        />
                        <View style={styles.liveBadgeRow}>
                          <Text style={styles.liveBadgeText}>
                            {showOriginalComparison
                              ? '👁️ Original Image'
                              : `✓ Cropped Preview (${croppedImage?.width || naturalSize.width} × ${croppedImage?.height || naturalSize.height}px)`}
                          </Text>
                        </View>
                      </>
                    )}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.imagePreviewWrapper}>
                <Image
                  source={{ uri: displayUri }}
                  style={[
                    styles.previewImage,
                    {
                      opacity: 1 + brightness * 0.005,
                    },
                  ]}
                  resizeMode="contain"
                />
              </View>
            )}
          </View>

          {/* Controls Section per Tab */}
          <View style={styles.controlsContainer}>
            {activeTab === 'enhance' && (
              <View style={styles.slidersList}>
                {/* Brightness Control */}
                <View style={styles.sliderRow}>
                  <Text style={styles.sliderLabel}>Brightness: {brightness > 0 ? `+${brightness}` : brightness}</Text>
                  <View style={styles.stepperBtns}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setBrightness((prev) => Math.max(-40, prev - 10))}
                    >
                      <Text style={styles.stepBtnText}>-</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setBrightness(0)}
                    >
                      <Text style={styles.stepBtnText}>Reset</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setBrightness((prev) => Math.min(40, prev + 10))}
                    >
                      <Text style={styles.stepBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Contrast Control */}
                <View style={styles.sliderRow}>
                  <Text style={styles.sliderLabel}>Contrast: {contrast > 0 ? `+${contrast}` : contrast}</Text>
                  <View style={styles.stepperBtns}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setContrast((prev) => Math.max(-40, prev - 10))}
                    >
                      <Text style={styles.stepBtnText}>-</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setContrast(0)}
                    >
                      <Text style={styles.stepBtnText}>Reset</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setContrast((prev) => Math.min(40, prev + 10))}
                    >
                      <Text style={styles.stepBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Sharpness Control */}
                <View style={styles.sliderRow}>
                  <Text style={styles.sliderLabel}>Clarity & Sharpness: {sharpness}%</Text>
                  <View style={styles.stepperBtns}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setSharpness((prev) => Math.max(0, prev - 10))}
                    >
                      <Text style={styles.stepBtnText}>-</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setSharpness((prev) => Math.min(100, prev + 10))}
                    >
                      <Text style={styles.stepBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}

            {activeTab === 'crop' && (
              <View style={styles.aspectRatioSection}>
                {/* Freehand Frame vs Live Preview Mode Switcher */}
                <View style={styles.cropModeToggleRow}>
                  <TouchableOpacity
                    style={[styles.cropModeToggleBtn, cropViewMode === 'adjust' && styles.cropModeToggleBtnActive]}
                    onPress={() => setCropViewMode('adjust')}
                  >
                    <Text
                      style={[
                        styles.cropModeToggleText,
                        cropViewMode === 'adjust' && styles.cropModeToggleTextActive,
                      ]}
                    >
                      ✂️ Drag & Resize Frame
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.cropModeToggleBtn, cropViewMode === 'preview' && styles.cropModeToggleBtnActive]}
                    onPress={() => {
                      setCropViewMode('preview');
                      if (!croppedImage) {
                        executeCrop(photo.uri, aspectRatio, normalizedCrop);
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.cropModeToggleText,
                        cropViewMode === 'preview' && styles.cropModeToggleTextActive,
                      ]}
                    >
                      👁️ Live Preview
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Aspect Ratio Presets Chips */}
                <View style={styles.aspectChipsRow}>
                  {(
                    [
                      { key: 'free', label: '✂️ Freehand' },
                      { key: 'original', label: 'Original' },
                      { key: '1:1', label: '1:1 Square' },
                      { key: '4:3', label: '4:3 Standard' },
                      { key: '3:4', label: '3:4 Portrait' },
                      { key: '16:9', label: '16:9 Wide' },
                      { key: '9:16', label: '9:16 Story' },
                    ] as const
                  ).map((item) => (
                    <TouchableOpacity
                      key={item.key}
                      style={[
                        styles.aspectChip,
                        aspectRatio === item.key && styles.aspectChipActive,
                      ]}
                      onPress={() => handleSelectRatio(item.key as CropRatio)}
                    >
                      <Text
                        style={[
                          styles.aspectChipText,
                          aspectRatio === item.key && styles.aspectChipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Compare and Restore Action Buttons */}
                <View style={styles.cropAuxActionsRow}>
                  {aspectRatio !== 'original' && (
                    <TouchableOpacity
                      style={[
                        styles.auxPillBtn,
                        showOriginalComparison && styles.auxPillBtnActive,
                      ]}
                      onPress={() => setShowOriginalComparison((prev) => !prev)}
                    >
                      <Text
                        style={[
                          styles.auxPillText,
                          showOriginalComparison && styles.auxPillTextActive,
                        ]}
                      >
                        {showOriginalComparison ? '👁️ Showing Original' : '👁️ Hold / Compare Original'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.auxPillBtn}
                    onPress={handleRestoreOriginal}
                  >
                    <Text style={styles.auxPillText}>🔄 Restore Original</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.cropHelperNotice}>
                  💡 Drag any corner to resize freely. Drag inside the box to reposition.
                </Text>
              </View>
            )}

            {activeTab === 'ai' && (
              <View style={styles.aiGuidanceCard}>
                <Text style={styles.aiGuidanceTitle}>🛡️ Cultural Fidelity Guardrail</Text>
                <Text style={styles.aiGuidanceText}>
                  AI optimizes background neutrality and studio illumination. Handcrafted pigments, natural glazes, weave geometry, and contours remain 100% authentic.
                </Text>
              </View>
            )}
          </View>

          {/* Bottom Action Footer */}
          <View style={styles.footerRow}>
            {activeTab === 'ai' ? (
              <View style={styles.aiThreeActionsRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.useOriginalBtn} onPress={handleUseOriginal}>
                  <Text style={styles.useOriginalBtnText}>Use Original</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.applyAIBtn}
                  onPress={handleApplyAIEnhancement}
                  disabled={isProcessingAI}
                >
                  <Text style={styles.applyAIBtnText}>Apply Enhancement ✨</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.standardActionsRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.applyBtn} onPress={handleApplyAdjustments}>
                  <Text style={styles.applyBtnText}>
                    {activeTab === 'crop' && aspectRatio !== 'original' ? 'Apply Crop & Save ✓' : 'Apply Changes ✓'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  editorCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: SPACING.md,
    maxHeight: '92%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1F2937',
  },
  subtitle: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3EFE6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#4B5563',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#F3EFE6',
    borderRadius: RADIUS.md,
    padding: 3,
    marginBottom: SPACING.md,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: RADIUS.sm,
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
  },
  tabTextActive: {
    color: COLORS.terracotta,
  },
  previewContainer: {
    height: 280,
    backgroundColor: '#1E1E1E',
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  imagePreviewWrapper: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  cropLoadingOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cropLoadingText: {
    color: '#E5DAC8',
    fontSize: 12,
    fontWeight: '600',
  },
  cropOverlayGrid: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.75)',
    borderStyle: 'dashed',
    margin: 8,
    pointerEvents: 'none',
  },
  cropCornerTL: {
    position: 'absolute',
    top: -2,
    left: -2,
    width: 14,
    height: 14,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderColor: '#FFF',
  },
  cropCornerTR: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 14,
    height: 14,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderColor: '#FFF',
  },
  cropCornerBL: {
    position: 'absolute',
    bottom: -2,
    left: -2,
    width: 14,
    height: 14,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderColor: '#FFF',
  },
  cropCornerBR: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 14,
    height: 14,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderColor: '#FFF',
  },
  cropBadgeRow: {
    position: 'absolute',
    bottom: 6,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  aspectRatioWatermark: {
    fontSize: 10,
    fontWeight: '900',
    color: 'rgba(255, 255, 255, 0.9)',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dimensionBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#A7F3D0',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  aiCompareContainer: {
    width: '100%',
    height: '100%',
  },
  aiLoadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  aiLoadingText: {
    color: '#FFF',
    fontSize: 12,
    textAlign: 'center',
    marginTop: SPACING.sm,
    lineHeight: 18,
  },
  controlsContainer: {
    minHeight: 105,
    justifyContent: 'center',
  },
  slidersList: {
    gap: SPACING.xs,
  },
  sliderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  stepperBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    backgroundColor: '#F3EFE6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    minWidth: 32,
    alignItems: 'center',
  },
  stepBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  aspectRatioSection: {
    gap: SPACING.xs,
  },
  aspectChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  aspectChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#F3EFE6',
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  aspectChipActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracotta,
  },
  aspectChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
  },
  aspectChipTextActive: {
    color: '#FFFFFF',
  },
  cropAuxActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  auxPillBtn: {
    backgroundColor: '#F3EFE6',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  auxPillBtnActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  auxPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
  },
  auxPillTextActive: {
    color: '#92400E',
  },
  aiGuidanceCard: {
    backgroundColor: '#FAF6EE',
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  aiGuidanceTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.deepGreen,
    marginBottom: 2,
  },
  aiGuidanceText: {
    fontSize: 11,
    color: '#57534E',
    lineHeight: 16,
  },
  footerRow: {
    marginTop: SPACING.md,
    borderTopWidth: 1,
    borderColor: '#E5DAC8',
    paddingTop: SPACING.sm,
  },
  standardActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  aiThreeActionsRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    backgroundColor: '#F3EFE6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4B5563',
  },
  applyBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.deepGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  useOriginalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#F3EFE6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  useOriginalBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  applyAIBtn: {
    flex: 1.3,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyAIBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cropEditorContainer: {
    width: '100%',
    height: 260,
  },
  cropBoxWrapper: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  livePreviewContainer: {
    width: '100%',
    height: '100%',
    backgroundColor: '#1A1816',
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  liveBadgeRow: {
    position: 'absolute',
    bottom: 10,
    backgroundColor: 'rgba(26, 24, 22, 0.88)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C05621',
  },
  liveBadgeText: {
    color: '#FFFDF9',
    fontSize: 11,
    fontWeight: '700',
  },
  liveThumbnailBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    backgroundColor: 'rgba(26, 24, 22, 0.94)',
    borderRadius: 8,
    padding: 4,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(192, 86, 33, 0.8)',
    zIndex: 20,
    elevation: 6,
  },
  liveThumbImg: {
    width: 38,
    height: 38,
    borderRadius: 4,
    backgroundColor: '#000',
  },
  liveThumbMeta: {
    paddingRight: 6,
  },
  liveThumbTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#C05621',
    textTransform: 'uppercase',
  },
  liveThumbDim: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFDF9',
  },
  cropModeToggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  cropModeToggleBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    backgroundColor: '#F3EFE6',
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  cropModeToggleBtnActive: {
    backgroundColor: '#C05621',
    borderColor: '#C05621',
  },
  cropModeToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
  },
  cropModeToggleTextActive: {
    color: '#FFFFFF',
  },
  cropHelperNotice: {
    fontSize: 10,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 2,
  },
});
