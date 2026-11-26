import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { offerService } from '@/services/offerService';

export interface MakeOfferModalProps {
  visible: boolean;
  productId: string;
  productTitle: string;
  originalPrice: number;
  artisanId?: string;
  buyerId?: string;
  minOrderQty?: number;
  maxStock?: number;
  language?: string;
  onSuccess: (offer: any) => void;
  onClose: () => void;
}

export const MakeOfferModal: React.FC<MakeOfferModalProps> = ({
  visible,
  productId,
  productTitle,
  originalPrice,
  artisanId,
  buyerId,
  minOrderQty = 1,
  maxStock = 50,
  language = 'en',
  onSuccess,
  onClose,
}) => {
  const [offeredPrice, setOfferedPrice] = useState<string>(
    String(Math.round(originalPrice * 0.85))
  );
  const [quantity, setQuantity] = useState<string>(String(minOrderQty || 1));
  const [buyerNote, setBuyerNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const numOfferedPrice = Math.max(1, parseFloat(offeredPrice) || 0);
  const numQty = Math.max(1, parseInt(quantity, 10) || 1);
  const totalOfferAmount = numOfferedPrice * numQty;
  const originalTotal = originalPrice * numQty;
  const discountAmount = Math.max(0, originalTotal - totalOfferAmount);
  const discountPct = originalPrice > 0 ? Math.round(((originalPrice - numOfferedPrice) / originalPrice) * 100) : 0;

  const handleSubmit = async () => {
    if (numOfferedPrice <= 0) {
      Alert.alert('Invalid Price', 'Please enter a valid offer price per unit.');
      return;
    }
    if (numQty < minOrderQty) {
      Alert.alert('Minimum Quantity', `Minimum order quantity for this item is ${minOrderQty} units.`);
      return;
    }
    if (numOfferedPrice >= originalPrice) {
      Alert.alert(
        'Tip',
        'Your offer is equal to or greater than the listed price! You can purchase directly via Buy Now, or proceed with your offer.'
      );
    }

    speechService.triggerHaptic('medium');
    setIsSubmitting(true);

    try {
      const offer = await offerService.createOffer({
        productId,
        productTitle,
        originalPrice,
        offeredPrice: numOfferedPrice,
        quantity: numQty,
        buyerNote: buyerNote.trim() || undefined,
        artisanId,
        buyerId,
      });

      speechService.triggerHaptic('success');
      onSuccess(offer);
      onClose();
    } catch (e: any) {
      Alert.alert('Offer Submission Note', e?.message || 'Could not submit offer. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.titleBox}>
              <Text style={styles.headerIcon}>🤝</Text>
              <View>
                <Text style={styles.modalTitle}>
                  {language === 'ta'
                    ? 'விலை பேரம் பேசுங்கள்'
                    : language === 'hi'
                      ? 'कीमत का प्रस्ताव दें (मोलभाव)'
                      : 'Make an Offer'}
                </Text>
                <Text style={styles.modalSub} numberOfLines={1}>
                  {productTitle}
                </Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Pricing Comparison Bar */}
          <View style={styles.priceOverviewCard}>
            <View style={styles.priceCol}>
              <Text style={styles.priceColLabel}>
                {language === 'ta' ? 'அசல் விலை' : language === 'hi' ? 'मूल मूल्य' : 'Original Price'}
              </Text>
              <Text style={styles.priceColOrig}>{formatCurrency(originalPrice)}/unit</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.priceCol}>
              <Text style={styles.priceColLabel}>
                {language === 'ta' ? 'உங்கள் விலை' : language === 'hi' ? 'आपका प्रस्ताव' : 'Your Offer'}
              </Text>
              <Text style={styles.priceColOffer}>{formatCurrency(numOfferedPrice)}/unit</Text>
            </View>
            {discountPct > 0 && (
              <View style={styles.discountBadge}>
                <Text style={styles.discountBadgeText}>-{discountPct}%</Text>
              </View>
            )}
          </View>

          {/* Inputs Section */}
          <View style={styles.inputsRow}>
            {/* Offered Unit Price */}
            <View style={[styles.inputGroup, { flex: 1.2 }]}>
              <Text style={styles.inputLabel}>
                {language === 'ta' ? 'வழங்கும் அலகு விலை (₹)' : language === 'hi' ? 'प्रस्तावित इकाई मूल्य (₹)' : 'Offered Unit Price (₹)'}
              </Text>
              <TextInput
                style={styles.numericInput}
                keyboardType="numeric"
                value={offeredPrice}
                onChangeText={setOfferedPrice}
                placeholder="₹"
              />
            </View>

            {/* Quantity */}
            <View style={[styles.inputGroup, { flex: 0.8 }]}>
              <Text style={styles.inputLabel}>
                {language === 'ta' ? 'அளவு (நகம்)' : language === 'hi' ? 'मात्रा (नग)' : 'Quantity (units)'}
              </Text>
              <TextInput
                style={styles.numericInput}
                keyboardType="numeric"
                value={quantity}
                onChangeText={setQuantity}
                placeholder="1"
              />
            </View>
          </View>

          {/* Optional Note */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>
              {language === 'ta' ? 'கைவினைஞருக்கு குறிப்பு (விருப்பமானது):' : language === 'hi' ? 'शिल्पकार के लिए संदेश (वैकल्पिक):' : 'Note to Artisan (Optional):'}
            </Text>
            <TextInput
              style={styles.noteInput}
              value={buyerNote}
              onChangeText={setBuyerNote}
              placeholder={
                language === 'ta'
                  ? 'கார்ப்பரேட் பரிசு, வழக்கமான மொத்த ஆர்டர் போன்றவை...'
                  : language === 'hi'
                    ? 'त्योहारी कॉर्पोरेट उपहार या थोक ऑर्डर हेतु...'
                    : 'e.g., Interested in bulk gifting, recurring festive order...'
              }
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={2}
            />
          </View>

          {/* Offer Summary Box */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryTextLabel}>
                {language === 'ta' ? 'மொத்த சலுகை தொகை:' : language === 'hi' ? 'कुल प्रस्तावित राशि:' : 'Total Proposed Value:'}
              </Text>
              <Text style={styles.summaryTextValue}>{formatCurrency(totalOfferAmount)}</Text>
            </View>
            {discountAmount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.savingText}>
                  {language === 'ta'
                    ? `மொத்த சேமிப்பு: ${formatCurrency(discountAmount)}`
                    : language === 'hi'
                      ? `आपकी बचत: ${formatCurrency(discountAmount)}`
                      : `Total Estimated Savings: ${formatCurrency(discountAmount)}`}
                </Text>
              </View>
            )}
          </View>

          {/* Submit Actions */}
          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={isSubmitting}>
              <Text style={styles.cancelBtnText}>
                {language === 'ta' ? 'ரத்து' : language === 'hi' ? 'रद्द करें' : 'Cancel'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>
                  {language === 'ta'
                    ? 'சலுகையை சமர்ப்பிக்கவும் →'
                    : language === 'hi'
                      ? 'प्रस्ताव भेजें →'
                      : 'Send Offer to Artisan →'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FAF6EE',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 36 : SPACING.lg,
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  titleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIcon: {
    fontSize: 26,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1C1917',
    fontFamily: 'serif',
  },
  modalSub: {
    fontSize: 12,
    color: '#78716C',
    marginTop: 2,
    maxWidth: 240,
  },
  closeBtn: {
    padding: 6,
    backgroundColor: '#E7DFC6',
    borderRadius: RADIUS.full,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#44403C',
  },
  priceOverviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  priceCol: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 30,
    backgroundColor: '#E5DAC8',
  },
  priceColLabel: {
    fontSize: 10,
    color: '#78716C',
    textTransform: 'uppercase',
    fontWeight: '700',
  },
  priceColOrig: {
    fontSize: 14,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
    fontWeight: '600',
    marginTop: 2,
  },
  priceColOffer: {
    fontSize: 15,
    color: COLORS.deepGreen || '#1B4D3E',
    fontWeight: '800',
    marginTop: 2,
  },
  discountBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: 6,
  },
  discountBadgeText: {
    fontSize: 11,
    color: '#166534',
    fontWeight: '800',
  },
  inputsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  inputGroup: {
    marginBottom: SPACING.sm,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#44403C',
    marginBottom: 4,
  },
  numericInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7CCC8',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1917',
  },
  noteInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7CCC8',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
    fontSize: 13,
    color: '#1C1917',
    minHeight: 50,
    textAlignVertical: 'top',
  },
  summaryCard: {
    backgroundColor: '#F5EBE1',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#E6D7C3',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryTextLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#57534E',
  },
  summaryTextValue: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.terracotta || '#C2410C',
  },
  savingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4B5563',
  },
  submitBtn: {
    flex: 2,
    backgroundColor: COLORS.terracotta || '#C2410C',
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
