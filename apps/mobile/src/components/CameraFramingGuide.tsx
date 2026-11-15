import React, { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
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
  hints,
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

  const resolvedHints = hints || [
    {
      key: 'lighting',
      icon: '💡',
      label:
        lang === 'ta'
          ? 'நல்ல வெளிச்சம் உள்ளது'
          : lang === 'hi'
          ? 'रोशनी पर्याप्त है'
          : 'Good lighting',
    },
    {
      key: 'framing',
      icon: '📐',
      label:
        lang === 'ta'
          ? 'சதுர சட்டத்திற்குள் வைக்கவும்'
          : lang === 'hi'
          ? 'शिल्प को चौकोर फ्रेम में रखें'
          : 'Keep craft centered',
    },
  ];

  const handleShutter = async () => {
    speechService.triggerHaptic('heavy');

    // 1. If CameraView ref is ready on native device with granted permission
    if (permission?.granted && cameraRef.current) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.85,
        });
        if (photo?.uri) {
          onPhotoCaptured?.(photo.uri);
          onCapture?.();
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
        onPhotoCaptured?.(uri);
        onCapture?.();
      }
    } catch {
      // If camera unavailable (e.g. on web or simulator), fallback to gallery picker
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
        onPhotoCaptured?.(uri);
        onGallerySelect?.();
      }
    } catch {
      onGallerySelect?.();
    }
  };

  const isNative = Platform.OS === 'android' || Platform.OS === 'ios';
  const hasPermission = permission?.granted;

  return (
    <View style={styles.container}>
      {/* 1:1 Framing Guide Viewfinder */}
      <View style={styles.viewfinder}>
        {isNative && hasPermission ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFillObject}
            facing="back"
          />
        ) : (
          <View style={styles.permissionFallback}>
            <Text style={styles.permissionIcon}>📷</Text>
            <Text style={styles.permissionTitle}>
              {lang === 'ta'
                ? 'கேமரா அனுமதி தேவை'
                : lang === 'hi'
                ? 'कैमरा अनुमति आवश्यक है'
                : 'Camera Access Needed'}
            </Text>
            <Text style={styles.permissionSubtitle}>
              {lang === 'ta'
                ? 'கைவினைப் புகைப்படங்களை துல்லியமாக எடுக்க கேமராவை இயக்கவும்'
                : lang === 'hi'
                ? 'शिल्प की स्पष्ट फोटो लेने के लिए कैमरा शुरू करें'
                : 'Enable camera to photograph handcrafted items with framing guides'}
            </Text>
            <TouchableOpacity
              style={styles.enableCameraButton}
              onPress={requestPermission}
              accessibilityRole="button"
            >
              <Text style={styles.enableCameraButtonText}>
                {lang === 'ta'
                  ? 'கேமராவை இயக்கு'
                  : lang === 'hi'
                  ? 'कैमरा चालू करें'
                  : 'Enable Camera'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pickGalleryFallback}
              onPress={handleGallery}
              accessibilityRole="button"
            >
              <Text style={styles.pickGalleryFallbackText}>
                {lang === 'ta'
                  ? '🖼️ கேலரியில் இருந்து தேர்வு செய்'
                  : lang === 'hi'
                  ? '🖼️ गैलरी से फोटो चुनें'
                  : '🖼️ Choose from Gallery'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Framing Corners */}
        <View style={[styles.corner, styles.cornerTL]} pointerEvents="none" />
        <View style={[styles.corner, styles.cornerTR]} pointerEvents="none" />
        <View style={[styles.corner, styles.cornerBL]} pointerEvents="none" />
        <View style={[styles.corner, styles.cornerBR]} pointerEvents="none" />

        {/* Center alignment crosshair */}
        <View style={styles.crosshairH} pointerEvents="none" />
        <View style={styles.crosshairV} pointerEvents="none" />

        {/* On-device Quality Hints Banner */}
        <View style={styles.hintsOverlay} pointerEvents="none">
          {resolvedHints.map((hint) => (
            <View key={hint.key} style={styles.hintChip}>
              <Text style={styles.hintIcon}>{hint.icon}</Text>
              <Text style={styles.hintText}>{hint.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Upload Progress Bar if active */}
      {uploadProgress !== null && uploadProgress !== undefined && (
        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBarFill, { width: `${uploadProgress}%` }]} />
          <Text style={styles.progressText}>
            {lang === 'ta'
              ? 'பதிவேற்றுகிறது: '
              : lang === 'hi'
              ? 'अपलोड हो रहा है: '
              : 'Uploading: '}
            {uploadProgress}%
          </Text>
        </View>
      )}

      {/* Control Strip */}
      <View style={styles.controlStrip}>
        {/* Gallery Multi-select button */}
        <TouchableOpacity
          style={styles.galleryButton}
          onPress={handleGallery}
          accessibilityLabel={`Open photo gallery, ${selectedCount} of ${maxCount} selected`}
          accessibilityRole="button"
        >
          <Text style={styles.galleryIcon}>🖼️</Text>
          <Text style={styles.galleryBadge}>
            {selectedCount}/{maxCount}
          </Text>
        </TouchableOpacity>

        {/* Big accessible Shutter Button */}
        <TouchableOpacity
          style={styles.shutterOuter}
          onPress={handleShutter}
          accessibilityLabel="Capture craft photo"
          accessibilityRole="button"
        >
          <View style={styles.shutterInner} />
        </TouchableOpacity>

        {/* Voice camera guidance prompt */}
        <TouchableOpacity
          style={styles.voiceGuideBtn}
          onPress={() => {
            speechService.triggerHaptic('light');
            const guidance =
              lang === 'ta'
                ? 'கைவினைப் பொருளை சதுர சட்டத்திற்குள் வைத்து வெளிச்சம் சரியாக உள்ளதா என பார்க்கவும். பின்னர் பொத்தானை அழுத்தவும்.'
                : lang === 'hi'
                ? 'शिल्प को स्क्रीन के चौकोर डिब्बे के बीच में रखें और रोशनी साफ रखें। फिर लाल बटन दबाएं।'
                : 'Center the craft inside the square frame with clear lighting, then tap the shutter button.';
            speechService.speak(guidance, lang);
          }}
          accessibilityLabel="Speak camera positioning guidance"
          accessibilityRole="button"
        >
          <Text style={styles.voiceGuideIcon}>🔊</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  viewfinder: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: 1,
    backgroundColor: '#1E232A',
    borderRadius: RADIUS.lg,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  permissionFallback: {
    padding: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionIcon: {
    fontSize: 40,
    marginBottom: SPACING.xs,
  },
  permissionTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 4,
  },
  permissionSubtitle: {
    color: '#CBD5E1',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: SPACING.md,
    paddingHorizontal: SPACING.sm,
  },
  enableCameraButton: {
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
    marginBottom: SPACING.xs,
  },
  enableCameraButtonText: {
    color: '#FFF',
    fontWeight: '700',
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
  corner: {
    position: 'absolute',
    width: 32,
    height: 32,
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
  crosshairH: {
    position: 'absolute',
    width: 36,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  crosshairV: {
    position: 'absolute',
    height: 36,
    width: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  hintsOverlay: {
    position: 'absolute',
    bottom: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  hintChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  hintIcon: {
    fontSize: 14,
  },
  hintText: {
    color: '#FFF',
    fontSize: 11,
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
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 2,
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
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    elevation: 5,
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.terracotta,
  },
  voiceGuideBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.creamMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  voiceGuideIcon: {
    fontSize: 22,
  },
});
