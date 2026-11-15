import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface RfqDraftData {
  categoryId: string;
  categoryName: string;
  title: string;
  quantity: number;
  targetPrice?: number;
  leadTimeDays: number;
  specifications: string;
}

interface RfqBuilderProps {
  initialCategory?: string;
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
  onSubmit,
  onCancel,
  isSubmitting = false,
}) => {
  const { i18n } = useTranslation();
  const lang = i18n.language || 'en';
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [quantity, setQuantity] = useState<number>(50);
  const [targetPrice, setTargetPrice] = useState<string>('500');
  const [leadTimeDays, setLeadTimeDays] = useState<number>(14);
  const [title, setTitle] = useState<string>('Custom Handcrafted Order');
  const [specifications, setSpecifications] = useState<string>('');

  const handleSelectCategory = (catId: string, name: string) => {
    speechService.triggerHaptic('light');
    setSelectedCategory(catId);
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
    });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Create Request for Quote (RFQ)</Text>
      <Text style={styles.subheading}>
        Select craft category and specify volume requirements for artisan matching.
      </Text>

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
});
