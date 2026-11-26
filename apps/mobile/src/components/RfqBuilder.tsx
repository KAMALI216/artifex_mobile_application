import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  ActivityIndicator,
  Switch,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';
import { apiClient } from '../services/api';

export interface RfqDraftData {
  categoryId: string;
  categoryName: string;
  title: string;
  quantity: number;
  targetPrice?: number;
  leadTimeDays: number;
  specifications: string;
  cluster?: string;
  deliveryLocation?: string;
  isCooperative?: boolean;
  referenceImageUri?: string;
  confidenceScore?: number;
}

interface RfqBuilderProps {
  initialCategory?: string;
  initialData?: Partial<RfqDraftData>;
  onSubmit: (rfq: RfqDraftData) => void;
  onCancel?: () => void;
  isSubmitting?: boolean;
}

const CATEGORY_OPTIONS = [
  { id: 'pottery', name: 'Pottery & Ceramics', icon: '🏺', hindi: 'मिट्टी के बर्तन', tamil: 'மண்பாண்டக் கலை' },
  { id: 'textiles', name: 'Textiles & Handloom', icon: '🧵', hindi: 'हथकरघा एवं वस्त्र', tamil: 'கைத்தறி மற்றும் ஜவுளி' },
  { id: 'woodwork', name: 'Woodwork & Carving', icon: '🪵', hindi: 'काष्ठ कला', tamil: 'மர வேலைப்பாடு' },
  { id: 'metalwork', name: 'Metal Crafts & Dhokra', icon: '🪙', hindi: 'धातु शिल्प', tamil: 'உலோகக் கைவினை' },
  { id: 'jewelry', name: 'Handmade Jewelry', icon: '💍', hindi: 'हस्तनिर्मित आभूषण', tamil: 'கைவினை நகைகள்' },
  { id: 'stone', name: 'Stone Carving', icon: '🗿', hindi: 'पत्थर शिल्प', tamil: 'கற்சிலை செதுக்குதல்' },
];

export const RfqBuilder: React.FC<RfqBuilderProps> = ({
  initialCategory = 'pottery',
  initialData,
  onSubmit,
  onCancel,
  isSubmitting = false,
}) => {
  const { i18n } = useTranslation();
  const lang = i18n.language || 'en';

  const resolveInitialCategory = () => {
    if (initialData?.categoryId) return initialData.categoryId;
    if (initialData?.categoryName) {
      const match = CATEGORY_OPTIONS.find((c) =>
        initialData.categoryName?.toLowerCase().includes(c.id) ||
        c.name.toLowerCase().includes(initialData.categoryName?.toLowerCase() || '')
      );
      if (match) return match.id;
    }
    return initialCategory;
  };

  const [selectedCategory, setSelectedCategory] = useState<string>(resolveInitialCategory);
  const [quantity, setQuantity] = useState<number>(initialData?.quantity || 50);
  const [targetPrice, setTargetPrice] = useState<string>(initialData?.targetPrice ? String(initialData.targetPrice) : '500');
  const [leadTimeDays, setLeadTimeDays] = useState<number>(initialData?.leadTimeDays || 14);
  const [title, setTitle] = useState<string>(initialData?.title || 'Custom Handcrafted Order');
  const [specifications, setSpecifications] = useState<string>(initialData?.specifications || '');
  const [cluster, setCluster] = useState<string>(initialData?.cluster || 'Pottery & Terracotta Cluster');
  const [deliveryLocation, setDeliveryLocation] = useState<string>(initialData?.deliveryLocation || 'Mumbai, Maharashtra');

  // Photo & Cooperative States
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(initialData?.referenceImageUri || null);
  const [photoConfidence, setPhotoConfidence] = useState<number | null>(null);
  const [isCooperative, setIsCooperative] = useState<boolean>(initialData?.isCooperative || false);

  React.useEffect(() => {
    if (initialData) {
      if (initialData.title) setTitle(initialData.title);
      if (initialData.specifications) setSpecifications(initialData.specifications);
      if (initialData.quantity) setQuantity(initialData.quantity);
      if (initialData.targetPrice) setTargetPrice(String(initialData.targetPrice));
      if (initialData.leadTimeDays) setLeadTimeDays(initialData.leadTimeDays);
      if (initialData.cluster) setCluster(initialData.cluster);
      if (initialData.deliveryLocation) setDeliveryLocation(initialData.deliveryLocation);
      if (initialData.referenceImageUri) setPhotoUri(initialData.referenceImageUri);
      if (initialData.isCooperative !== undefined) setIsCooperative(initialData.isCooperative);
      if (initialData.categoryName) {
        const match = CATEGORY_OPTIONS.find((c) =>
          initialData.categoryName?.toLowerCase().includes(c.id) ||
          c.name.toLowerCase().includes(initialData.categoryName?.toLowerCase() || '')
        );
        if (match) setSelectedCategory(match.id);
      }
    }
  }, [initialData]);

  const handlePickPhoto = async () => {
    try {
      speechService.triggerHaptic('light');
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Please allow gallery access to upload a craft sample photo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
        base64: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) return;

      const asset = result.assets[0];
      setPhotoUri(asset.uri);
      setIsAnalyzingPhoto(true);

      const b64 = asset.base64 || '';
      const aiRes = await apiClient.photoToRfq(b64, 'image/jpeg');
      if (aiRes && aiRes.data) {
        const d = aiRes.data;
        if (d.title) setTitle(d.title);
        if (d.specifications) setSpecifications(d.specifications);
        if (d.estimated_budget_unit) setTargetPrice(d.estimated_budget_unit.toString());
        if (d.estimated_lead_time_days) setLeadTimeDays(d.estimated_lead_time_days);
        if (d.confidence) setPhotoConfidence(d.confidence);

        // Match category
        const cLower = (d.craft_type || '').toLowerCase();
        const matched = CATEGORY_OPTIONS.find((c) =>
          cLower.includes(c.id) || c.name.toLowerCase().includes(cLower)
        );
        if (matched) {
          setSelectedCategory(matched.id);
          setCluster(`${matched.name} Cluster`);
        }
        speechService.speak(
          lang === 'ta'
            ? 'புகைப்படம் ஆய்வு செய்யப்பட்டது. RFQ விவரங்கள் பூர்த்தி செய்யப்பட்டன.'
            : lang === 'hi'
            ? 'फोटो का विश्लेषण हो गया। आवश्यकताएं भर दी गई हैं।'
            : 'Photo analyzed. RFQ draft specifications populated from reference image.',
          lang
        );
      }
    } catch (err: any) {
      console.warn('Photo to RFQ error:', err);
      Alert.alert('Notice', 'Could not analyze photo automatically. You can enter details manually.');
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  const handleSelectCategory = (catId: string, name: string) => {
    speechService.triggerHaptic('light');
    setSelectedCategory(catId);
    setCluster(`${name} Cluster`);
    speechService.speak(name);
  };

  const handleQuantityDelta = (delta: number) => {
    speechService.triggerHaptic('light');
    setQuantity((prev) => Math.max(1, prev + delta));
  };

  const handleSubmit = () => {
    speechService.triggerHaptic('success');
    const selected = CATEGORY_OPTIONS.find((c) => c.id === selectedCategory);
    onSubmit({
      categoryId: selectedCategory,
      categoryName: selected?.name || selectedCategory,
      title: title.trim() || 'Custom Bulk Order',
      quantity,
      targetPrice: targetPrice ? parseFloat(targetPrice) : undefined,
      leadTimeDays,
      specifications: specifications.trim(),
      cluster: cluster.trim() || `${selected?.name || selectedCategory} Cluster`,
      deliveryLocation: deliveryLocation.trim() || 'Pan-India',
      isCooperative,
      referenceImageUri: photoUri || undefined,
      confidenceScore: photoConfidence || undefined,
    });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Create Request for Quote (RFQ)</Text>
      <Text style={styles.subheading}>
        Select craft category and specify volume requirements for artisan matching.
      </Text>

      {/* Start From Photo AI Banner */}
      <View style={styles.photoBanner}>
        <View style={styles.photoBannerHeader}>
          <Text style={styles.photoBannerTitle}>📸 Start from a Photo (Artifex Vision)</Text>
          <Text style={styles.photoBannerSub}>
            Upload an image of a handmade craft sample to auto-fill specifications using Artifex Vision.
          </Text>
        </View>

        {photoUri ? (
          <View style={styles.photoPreviewCard}>
            <Image source={{ uri: photoUri }} style={styles.photoThumb} />
            <View style={styles.photoDetailsCol}>
              <View style={styles.confidencePill}>
                <Text style={styles.confidenceText}>
                  🎯 {photoConfidence ? Math.round(photoConfidence * 100) : 92}% Vision Match
                </Text>
              </View>
              <Text style={styles.photoLoadedNotice}>Specifications populated below</Text>
              <TouchableOpacity style={styles.changePhotoBtn} onPress={handlePickPhoto}>
                <Text style={styles.changePhotoText}>🔄 Change Photo</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.uploadSampleBtn}
            onPress={handlePickPhoto}
            disabled={isAnalyzingPhoto}
          >
            {isAnalyzingPhoto ? (
              <View style={styles.analyzingRow}>
                <ActivityIndicator size="small" color={COLORS.deepGreen} />
                <Text style={styles.analyzingText}>Analyzing craft with Artifex Vision...</Text>
              </View>
            ) : (
              <Text style={styles.uploadSampleBtnText}>📷 Upload Sample Craft Photo</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* 1. Category Selection with Icons */}
      <Text style={styles.sectionLabel}>1. Craft Category</Text>
      <View style={styles.categoryGrid}>
        {CATEGORY_OPTIONS.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              testID={`rfq-category-${cat.id}`}
              style={[styles.categoryCard, isSelected && styles.categoryCardSelected]}
              onPress={() => handleSelectCategory(cat.id, cat.name)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
            >
              <Text style={styles.categoryIcon}>{cat.icon}</Text>
              <Text style={[styles.categoryTitle, isSelected && styles.categoryTitleSelected]}>
                {lang === 'ta' ? cat.tamil : lang === 'hi' ? cat.hindi : cat.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 2. Order Quantity Counter */}
      <Text style={styles.sectionLabel}>2. Order Volume (Units)</Text>
      <View style={styles.counterRow}>
        <TouchableOpacity
          testID="rfq-qty-dec-10"
          style={styles.counterBtn}
          onPress={() => handleQuantityDelta(-10)}
        >
          <Text style={styles.counterBtnText}>-10</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="rfq-qty-dec-1"
          style={styles.counterBtn}
          onPress={() => handleQuantityDelta(-1)}
        >
          <Text style={styles.counterBtnText}>-1</Text>
        </TouchableOpacity>

        <View style={styles.counterValueContainer}>
          <Text testID="rfq-qty-display" style={styles.counterValue}>
            {quantity}
          </Text>
          <Text style={styles.counterUnit}>units</Text>
        </View>

        <TouchableOpacity
          testID="rfq-qty-inc-1"
          style={styles.counterBtn}
          onPress={() => handleQuantityDelta(1)}
        >
          <Text style={styles.counterBtnText}>+1</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="rfq-qty-inc-10"
          style={styles.counterBtn}
          onPress={() => handleQuantityDelta(10)}
        >
          <Text style={styles.counterBtnText}>+10</Text>
        </TouchableOpacity>
      </View>

      {/* 3. Target Price & Lead Time */}
      <View style={styles.twoColumnRow}>
        <View style={styles.halfColumn}>
          <Text style={styles.sectionLabel}>Target Price (₹/unit)</Text>
          <TextInput
            testID="rfq-target-price-input"
            style={styles.input}
            value={targetPrice}
            onChangeText={setTargetPrice}
            keyboardType="numeric"
            placeholder="e.g. 750"
          />
        </View>
        <View style={styles.halfColumn}>
          <Text style={styles.sectionLabel}>Needed In (Days)</Text>
          <TextInput
            testID="rfq-lead-time-input"
            style={styles.input}
            value={String(leadTimeDays)}
            onChangeText={(txt) => setLeadTimeDays(parseInt(txt, 10) || 7)}
            keyboardType="numeric"
            placeholder="14"
          />
        </View>
      </View>

      {/* 4. Order Title & Specifications */}
      <Text style={styles.sectionLabel}>Order Title</Text>
      <TextInput
        testID="rfq-title-input"
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. 50 Terracotta Glazed Chai Cups"
      />

      <Text style={styles.sectionLabel}>Target Artisan Cluster</Text>
      <TextInput
        style={styles.input}
        value={cluster}
        onChangeText={setCluster}
        placeholder="e.g. Gorakhpur Terracotta Cluster, Salem Pottery"
      />

      <Text style={styles.sectionLabel}>Delivery Destination / City</Text>
      <TextInput
        style={styles.input}
        value={deliveryLocation}
        onChangeText={setDeliveryLocation}
        placeholder="e.g. Mumbai, Maharashtra"
      />

      <Text style={styles.sectionLabel}>Specifications & Customization Details</Text>
      <TextInput
        testID="rfq-spec-input"
        style={[styles.input, styles.textArea]}
        value={specifications}
        onChangeText={setSpecifications}
        multiline
        numberOfLines={3}
        placeholder="Specific dimensions, natural glazes, terracotta clay type, logo engraving..."
      />

      {/* Cooperative Bulk Order Option */}
      <View style={styles.coopToggleCard}>
        <View style={styles.coopToggleTextCol}>
          <Text style={styles.coopToggleTitle}>🤝 Cooperative Bulk Order</Text>
          <Text style={styles.coopToggleSub}>
            Allows multiple artisans from the same cluster/SHG to fulfill large volumes collaboratively.
          </Text>
        </View>
        <Switch
          value={isCooperative}
          onValueChange={(val) => {
            speechService.triggerHaptic('light');
            setIsCooperative(val);
          }}
          trackColor={{ false: COLORS.border, true: COLORS.deepGreen }}
          thumbColor={isCooperative ? COLORS.surface : COLORS.creamMuted}
        />
      </View>

      {/* Action Buttons */}
      <View style={styles.actionRow}>
        {onCancel && (
          <TouchableOpacity
            testID="rfq-cancel-btn"
            style={styles.cancelButton}
            onPress={onCancel}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          testID="rfq-submit-btn"
          style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={isSubmitting}
        >
          <Text style={styles.submitButtonText}>
            {isSubmitting ? 'Matching Artisans...' : 'Submit RFQ'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  content: {
    padding: SPACING.md,
  },
  heading: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  subheading: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginBottom: SPACING.lg,
  },
  sectionLabel: {
    ...TYPOGRAPHY.label,
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
    marginTop: SPACING.sm,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginBottom: SPACING.md,
  },
  categoryCard: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.creamBorder,
    padding: SPACING.sm,
    alignItems: 'center',
  },
  categoryCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.terracottaLight,
  },
  categoryIcon: {
    fontSize: 28,
    marginBottom: SPACING.xs,
  },
  categoryTitle: {
    ...TYPOGRAPHY.bodySmall,
    fontWeight: '600',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  categoryTitleSelected: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  categoryHindi: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.surface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderColor: COLORS.creamBorder,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  counterBtn: {
    backgroundColor: COLORS.creamSurface,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  counterBtnText: {
    fontWeight: '700',
    color: COLORS.primary,
    fontSize: 14,
  },
  counterValueContainer: {
    minWidth: 80,
    alignItems: 'center',
  },
  counterValue: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  counterUnit: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  halfColumn: {
    flex: 1,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
  },
  textArea: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
    marginBottom: SPACING.xl,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  cancelButtonText: {
    ...TYPOGRAPHY.button,
    color: COLORS.textSecondary,
  },
  submitButton: {
    flex: 2,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    ...TYPOGRAPHY.button,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  photoBanner: {
    backgroundColor: '#FAF5EE',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E6D7C3',
    marginBottom: SPACING.md,
  },
  photoBannerHeader: {
    marginBottom: SPACING.xs,
  },
  photoBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  photoBannerSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 16,
    marginTop: 2,
  },
  uploadSampleBtn: {
    backgroundColor: COLORS.surface,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
  uploadSampleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  analyzingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  analyzingText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  photoPreviewCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    padding: SPACING.xs,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    gap: 10,
    marginTop: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  photoThumb: {
    width: 60,
    height: 60,
    borderRadius: RADIUS.xs,
  },
  photoDetailsCol: {
    flex: 1,
    gap: 4,
  },
  confidencePill: {
    backgroundColor: '#E6F4EA',
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  confidenceText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#137333',
  },
  photoLoadedNotice: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  changePhotoBtn: {
    alignSelf: 'flex-start',
  },
  changePhotoText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  coopToggleCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F3F9F5',
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#34A853',
    marginVertical: SPACING.sm,
    gap: 10,
  },
  coopToggleTextCol: {
    flex: 1,
  },
  coopToggleTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#137333',
  },
  coopToggleSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    lineHeight: 15,
    marginTop: 2,
  },
});
