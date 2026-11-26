import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Image,
  Modal,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';

export interface QualityHint {
  key: string;
  icon: string;
  label: string;
}

export interface CameraFramingGuideProps {
  hints?: QualityHint[];
  selectedCount?: number;
  maxCount?: number;
  onCapture?: () => void;
  onGallerySelect?: () => void;
  onPhotoCaptured?: (uri: string) => void;
  uploadProgress?: number | null; // 0-100 if uploading
}

export const CameraFramingGuide: React.FC<CameraFramingGuideProps> = ({
  selectedCount = 0,
  maxCount = 6,
  onCapture,
  onGallerySelect,
  onPhotoCaptured,
  uploadProgress,
}) => {
  const { i18n } = useTranslation();
  const lang = i18n.language || 'en';

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

  // Flow states
  const [showGuidanceModal, setShowGuidanceModal] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [capturedPreviewUri, setCapturedPreviewUri] = useState<string | null>(null);
  const [flashMode, setFlashMode] = useState<'off' | 'on' | 'auto'>('off');

  // Turn off torch when closing camera or unmounting
  useEffect(() => {
    return () => {
      setFlashMode('off');
    };
  }, []);

  const handleToggleFlashMode = () => {
    speechService.triggerHaptic('light');
    setFlashMode((prev) => {
      if (prev === 'off') return 'on';
      if (prev === 'on') return 'auto';
      return 'off';
    });
  };

  const handleCloseCamera = () => {
    speechService.triggerHaptic('light');
    setFlashMode('off');
    setIsCameraActive(false);
    setCapturedPreviewUri(null);
  };

  const guidelines = [
    {
      id: 'lighting',
      icon: '💡',
      title: lang === 'ta' ? 'நல்ல வெளிச்சம்' : lang === 'hi' ? 'अच्छी रोशनी' : 'Good lighting',
      desc:
        lang === 'ta'
          ? 'போதுமான இயற்கை அல்லது பிரகாசமான ஒளியைப் பயன்படுத்தவும்.'
          : lang === 'hi'
            ? 'पर्याप्त प्राकृतिक या चमकदार रोशनी का उपयोग करें।'
            : 'Use sufficient natural or bright light.',
    },
    {
      id: 'center',
      icon: '📐',
      title: lang === 'ta' ? 'மையத்தில் வைக்கவும்' : lang === 'hi' ? 'शिल्प को केंद्र में रखें' : 'Keep craft centred',
      desc:
        lang === 'ta'
          ? 'கைவினைப் பொருளை சட்டத்தின் மையப்பகுதியில் பொருத்தவும்.'
          : lang === 'hi'
            ? 'उत्पाद को फ्रेम के बीच में रखें।'
            : 'Position the product inside the frame.',
    },
    {
      id: 'distance',
      icon: '🔍',
      title: lang === 'ta' ? 'சரியான தூரம்' : lang === 'hi' ? 'उचित दूरी' : 'Maintain optimal distance',
      desc:
        lang === 'ta'
          ? 'மிகவும் அருகிலோ அல்லது வெகு தொலைவிலோ படம் எடுப்பதைத் தவிர்க்கவும்.'
          : lang === 'hi'
            ? 'बहुत पास या बहुत दूर से फोटो लेने से बचें।'
            : 'Avoid taking photos too close or too far away.',
    },
    {
      id: 'steady',
      icon: '💨',
      title: lang === 'ta' ? 'அசையாமல் பிடிக்கவும்' : lang === 'hi' ? 'कैमरा स्थिर रखें' : 'Hold camera steady',
      desc:
        lang === 'ta'
          ? 'மங்கலான படங்களைத் தவிர்க்க கைபேசியை அசையாமல் பிடிக்கவும்.'
          : lang === 'hi'
            ? 'धुंधली तस्वीरों से बचने के लिए कैमरा स्थिर रखें।'
            : 'Avoid blurry images by keeping your hands steady.',
    },
  ];

  // Step 1: User taps trigger -> Open guidance popup
  const handleOpenGuidancePopup = () => {
    speechService.triggerHaptic('light');
    setShowGuidanceModal(true);
  };

  // Step 2: User confirms guidance -> Open live camera
  const handleConfirmGuidanceAndOpenCamera = () => {
    speechService.triggerHaptic('medium');
    setShowGuidanceModal(false);
    setIsCameraActive(true);
  };

  const handleShutter = async () => {
    speechService.triggerHaptic('heavy');

    // 1. If CameraView ref is ready on native device with granted permission
    if (permission?.granted && cameraRef.current) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.85,
        });
        if (photo?.uri) {
          // Step 3: Show actual photo preview & turn off torch
          setFlashMode('off');
          setCapturedPreviewUri(photo.uri);
          return;
        }
      } catch {
        // Fallback to ImagePicker launchCameraAsync below
      }
    }

    // 2. Fallback to native camera launcher via ImagePicker
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const uri = result.assets[0].uri;
        setFlashMode('off');
        setCapturedPreviewUri(uri);
      }
    } catch {
      handleGallery();
    }
  };

  const handleGallery = async () => {
    speechService.triggerHaptic('light');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const uri = result.assets[0].uri;
        setFlashMode('off');
        setCapturedPreviewUri(uri);
        onGallerySelect?.();
      }
    } catch {
      onGallerySelect?.();
    }
  };

  // Step 4: User confirms "Use Photo"
  const handleUseConfirmedPhoto = () => {
    speechService.triggerHaptic('success');
    setFlashMode('off');
    setIsCameraActive(false);
    if (capturedPreviewUri) {
      onPhotoCaptured?.(capturedPreviewUri);
      onCapture?.();
      setCapturedPreviewUri(null);
    }
  };

  // User taps "Retake"
  const handleRetakePhoto = () => {
    speechService.triggerHaptic('light');
    setCapturedPreviewUri(null);
  };

  const isNative = Platform.OS === 'android' || Platform.OS === 'ios';
  const hasPermission = permission?.granted;

  return (
    <View style={styles.container}>
      {/* Step 1 Popup Modal: Photography Guidance Popup */}
      <Modal
        visible={showGuidanceModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowGuidanceModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.guidanceCard}>
            <View style={styles.guidanceHeader}>
              <Text style={styles.guidanceHeaderIcon}>📸</Text>
              <Text style={styles.guidanceTitle}>
                {lang === 'ta'
                  ? 'புகைப்பட வழிகாட்டுதல்கள்'
                  : lang === 'hi'
                    ? 'फोटोग्राफी दिशानिर्देश'
                    : 'Photography Guidelines'}
              </Text>
            </View>

            <Text style={styles.guidanceSubtitle}>
              {lang === 'ta'
                ? 'உங்கள் கைவினைப் பொருளின் அழகை வாங்குபவர்களுக்கு துல்லியமாக காட்ட இந்த 4 விதிகளைப் பின்பற்றவும்:'
                : lang === 'hi'
                  ? 'खरीदारों को अपने शिल्प की सुंदरता दिखाने के लिए इन 4 नियमों का पालन करें:'
                  : 'Follow these 4 guidelines to capture your craft piece accurately for buyers:'}
            </Text>

            {/* 4 Guidelines List */}
            <View style={styles.guidanceList}>
              {guidelines.map((g, idx) => (
                <View key={g.id} style={styles.guidanceItem}>
                  <Text style={styles.guidanceItemIcon}>{g.icon}</Text>
                  <View style={styles.guidanceItemTextCol}>
                    <Text style={styles.guidanceItemTitle}>
                      {idx + 1}. {g.title}
                    </Text>
                    <Text style={styles.guidanceItemDesc}>{g.desc}</Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Action Buttons: OK / Open Camera & Cancel */}
            <View style={styles.guidanceActionRow}>
              <TouchableOpacity
                style={styles.cancelGuidanceBtn}
                onPress={() => setShowGuidanceModal(false)}
              >
                <Text style={styles.cancelGuidanceText}>
                  {lang === 'ta' ? 'ரத்துசெய்' : lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmGuidanceBtn}
                onPress={handleConfirmGuidanceAndOpenCamera}
              >
                <Text style={styles.confirmGuidanceText}>
                  ✓ {lang === 'ta' ? 'சரி / கேமராவைத் திற' : lang === 'hi' ? 'ठीक है / कैमरा खोलें' : 'OK / Open Camera'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Viewfinder or Camera Trigger Area */}
      <View style={styles.viewfinder}>
        {capturedPreviewUri ? (
          // Step 3: Photo Preview Overlay with Retake & Use Photo
          <View style={styles.previewContainer}>
            <Image source={{ uri: capturedPreviewUri }} style={styles.previewImage} resizeMode="contain" />
            <View style={styles.previewControlsOverlay}>
              <TouchableOpacity style={styles.retakeBtn} onPress={handleRetakePhoto}>
                <Text style={styles.retakeBtnText}>
                  🔄 {lang === 'ta' ? 'மீண்டும் எடு' : lang === 'hi' ? 'फिर से लें' : 'Retake'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.usePhotoBtn} onPress={handleUseConfirmedPhoto}>
                <Text style={styles.usePhotoBtnText}>
                  ✓ {lang === 'ta' ? 'இப்படத்தைப் பயன்படுத்து' : lang === 'hi' ? 'फोटो का उपयोग करें' : 'Use Photo'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : isCameraActive ? (
          // Step 2: Live Viewfinder WITHOUT the four suggestions or instructional overlays
          <>
            {isNative && hasPermission ? (
              <CameraView
                ref={cameraRef}
                style={StyleSheet.absoluteFillObject}
                facing="back"
                enableTorch={flashMode === 'on'}
                flash={flashMode}
              />
            ) : (
              <View style={styles.permissionFallback}>
                <Text style={styles.permissionIcon}>📷</Text>
                <Text style={styles.permissionTitle}>
                  {lang === 'ta' ? 'கேமரா தயார்' : lang === 'hi' ? 'कैमरा तैयार' : 'Camera Ready'}
                </Text>
                <TouchableOpacity
                  style={styles.enableCameraButton}
                  onPress={requestPermission}
                >
                  <Text style={styles.enableCameraButtonText}>
                    {lang === 'ta' ? 'அனுமதி வழங்கு' : lang === 'hi' ? 'अनुमति दें' : 'Grant Permission'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Clean 1:1 Framing Corners without intrusive text overlays */}
            <View style={[styles.corner, styles.cornerTL]} pointerEvents="none" />
            <View style={[styles.corner, styles.cornerTR]} pointerEvents="none" />
            <View style={[styles.corner, styles.cornerBL]} pointerEvents="none" />
            <View style={[styles.corner, styles.cornerBR]} pointerEvents="none" />

            {/* Flash / Torch Toggle Button at Top-Right of Camera Preview */}
            <TouchableOpacity
              style={[
                styles.torchButton,
                flashMode === 'on' && styles.torchButtonActive,
                flashMode === 'auto' && styles.torchButtonAuto,
              ]}
              onPress={handleToggleFlashMode}
              accessibilityRole="button"
              accessibilityLabel={`Camera flash: ${flashMode.toUpperCase()}. Tap to toggle.`}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.torchIcon}>
                {flashMode === 'on' ? '🔦' : flashMode === 'auto' ? '⚡' : '⚡'}
              </Text>
              <Text style={[styles.torchLabel, flashMode === 'on' && styles.torchLabelActive]}>
                {flashMode === 'off' ? 'OFF' : flashMode === 'on' ? 'ON' : 'AUTO'}
              </Text>
            </TouchableOpacity>

            {/* Close Camera Button at Top-Left */}
            <TouchableOpacity
              style={styles.closeCameraBtn}
              onPress={handleCloseCamera}
              accessibilityRole="button"
              accessibilityLabel="Close camera"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.closeCameraIcon}>✕</Text>
            </TouchableOpacity>
          </>
        ) : (
          // Initial Inactive State: Prompts user to tap Take Photo to view guidance first
          <View style={styles.inactivePromptContainer}>
            <Text style={styles.inactiveCameraIcon}>📸</Text>
            <Text style={styles.inactiveCameraTitle}>
              {lang === 'ta' ? 'கைவினைப் புகைப்படம் எடுக்கவும்' : lang === 'hi' ? 'शिल्प की फोटो लें' : 'Take Craft Photo'}
            </Text>
            <Text style={styles.inactiveCameraDesc}>
              {lang === 'ta'
                ? 'வழிகாட்டுதல்களைப் படித்து கேமராவைத் தொடங்க "புகைப்படம் எடு" பொத்தானைத் தொடவும்.'
                : lang === 'hi'
                  ? 'दिशानिर्देश देखने और कैमरा शुरू करने के लिए "फोटो लें" दबाएं।'
                  : 'Tap "Take Photo" to view framing guidelines and launch camera.'}
            </Text>

            <TouchableOpacity
              style={styles.launchCameraBtn}
              onPress={handleOpenGuidancePopup}
            >
              <Text style={styles.launchCameraBtnText}>
                📷 {lang === 'ta' ? 'புகைப்படம் எடு' : lang === 'hi' ? 'फोटो लें' : 'Take Photo'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.pickGalleryFallback}
              onPress={handleGallery}
            >
              <Text style={styles.pickGalleryFallbackText}>
                🖼️ {lang === 'ta' ? 'கேலரியில் இருந்து தேர்வு செய்' : lang === 'hi' ? 'गैलरी से चुनें' : 'Choose from Gallery'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Upload Progress Bar if active */}
      {uploadProgress !== null && uploadProgress !== undefined && (
        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBarFill, { width: `${uploadProgress}%` }]} />
          <Text style={styles.progressText}>
            {lang === 'ta' ? 'பதிவேற்றுகிறது: ' : lang === 'hi' ? 'अपलोड हो रहा है: ' : 'Uploading: '}
            {uploadProgress}%
          </Text>
        </View>
      )}

      {/* Control Strip for Live Camera */}
      {isCameraActive && !capturedPreviewUri && (
        <View style={styles.controlStrip}>
          {/* Gallery Button */}
          <TouchableOpacity
            style={styles.galleryButton}
            onPress={handleGallery}
            accessibilityLabel={`Open photo gallery, ${selectedCount} of ${maxCount} selected`}
          >
            <Text style={styles.galleryIcon}>🖼️</Text>
            <Text style={styles.galleryBadge}>
              {selectedCount}/{maxCount}
            </Text>
          </TouchableOpacity>

          {/* Shutter Button */}
          <TouchableOpacity
            style={styles.shutterOuter}
            onPress={handleShutter}
            accessibilityLabel="Capture craft photo"
          >
            <View style={styles.shutterInner} />
          </TouchableOpacity>

          {/* Re-open Guidelines Popup */}
          <TouchableOpacity
            style={styles.guideInfoBtn}
            onPress={() => setShowGuidanceModal(true)}
            accessibilityLabel="View photography guidelines"
          >
            <Text style={styles.guideInfoIcon}>💡</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    width: '100%',
    marginVertical: SPACING.sm,
  },
  viewfinder: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: 1,
    backgroundColor: '#1E293B',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.border,
  },
  inactivePromptContainer: {
    padding: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  inactiveCameraIcon: {
    fontSize: 48,
    marginBottom: 8,
  },
  inactiveCameraTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 4,
    textAlign: 'center',
  },
  inactiveCameraDesc: {
    fontSize: 12,
    color: '#CBD5E1',
    textAlign: 'center',
    marginBottom: SPACING.md,
    lineHeight: 18,
    paddingHorizontal: SPACING.sm,
  },
  launchCameraBtn: {
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: SPACING.xl,
    paddingVertical: 12,
    borderRadius: RADIUS.full,
    marginBottom: SPACING.xs,
  },
  launchCameraBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  pickGalleryFallback: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  pickGalleryFallbackText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
  },
  previewContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
    backgroundColor: '#000',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewControlsOverlay: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  retakeBtn: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFF',
  },
  retakeBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 13,
  },
  usePhotoBtn: {
    flex: 1,
    backgroundColor: COLORS.deepGreen,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  usePhotoBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 13,
  },
  permissionFallback: {
    padding: SPACING.md,
    alignItems: 'center',
  },
  permissionIcon: {
    fontSize: 36,
    marginBottom: 4,
  },
  permissionTitle: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
  },
  enableCameraButton: {
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  enableCameraButtonText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 13,
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: COLORS.terracotta,
  },
  cornerTL: {
    top: 12,
    left: 12,
    borderTopWidth: 4,
    borderLeftWidth: 4,
  },
  cornerTR: {
    top: 12,
    right: 12,
    borderTopWidth: 4,
    borderRightWidth: 4,
  },
  cornerBL: {
    bottom: 12,
    left: 12,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
  },
  cornerBR: {
    bottom: 12,
    right: 12,
    borderBottomWidth: 4,
    borderRightWidth: 4,
  },
  torchButton: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  torchButtonActive: {
    backgroundColor: 'rgba(194, 65, 12, 0.9)',
    borderColor: '#FDBA74',
  },
  torchButtonAuto: {
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderColor: '#93C5FD',
  },
  torchIcon: {
    fontSize: 16,
  },
  torchLabel: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '800',
  },
  torchLabelActive: {
    color: '#FFF',
  },
  closeCameraBtn: {
    position: 'absolute',
    top: 14,
    left: 14,
    zIndex: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: 22,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  closeCameraIcon: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  progressBarContainer: {
    width: '100%',
    maxWidth: 340,
    height: 18,
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    marginTop: SPACING.sm,
    position: 'relative',
    justifyContent: 'center',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.deepGreen,
  },
  progressText: {
    position: 'absolute',
    alignSelf: 'center',
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  controlStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 340,
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.sm,
  },
  galleryButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  galleryIcon: {
    fontSize: 22,
  },
  galleryBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: COLORS.deepGreen,
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
  shutterInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.terracotta,
  },
  guideInfoBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.creamMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  guideInfoIcon: {
    fontSize: 22,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  guidanceCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    elevation: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  guidanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  guidanceHeaderIcon: {
    fontSize: 24,
  },
  guidanceTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  guidanceSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
  guidanceList: {
    gap: 12,
    marginBottom: SPACING.lg,
  },
  guidanceItem: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  guidanceItemIcon: {
    fontSize: 20,
    marginTop: 2,
  },
  guidanceItemTextCol: {
    flex: 1,
  },
  guidanceItemTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 2,
  },
  guidanceItemDesc: {
    fontSize: 11,
    color: COLORS.textMuted,
    lineHeight: 16,
  },
  guidanceActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  cancelGuidanceBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cancelGuidanceText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  confirmGuidanceBtn: {
    flex: 1.5,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
  },
  confirmGuidanceText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFF',
  },
});
