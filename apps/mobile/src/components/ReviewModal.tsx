import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface ReviewSubmitData {
  orderId: string;
  rating: number;
  comment: string;
}

interface ReviewModalProps {
  visible: boolean;
  orderId: string;
  artisanName?: string;
  productTitle?: string;
  onClose: () => void;
  onSubmit: (data: ReviewSubmitData) => Promise<void> | void;
  isSubmitting?: boolean;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  visible,
  orderId,
  artisanName = 'Artisan',
  productTitle = 'Handcrafted Item',
  onClose,
  onSubmit,
  isSubmitting = false,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState<string>('');

  const handleSelectStar = (stars: number) => {
    speechService.triggerHaptic('light');
    setRating(stars);
    speechService.speak(`${stars} star rating selected`);
  };

  const handleSubmit = async () => {
    speechService.triggerHaptic('success');
    await onSubmit({
      orderId,
      rating,
      comment: comment.trim(),
    });
    setComment('');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard} testID={`review-modal-${orderId}`}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Review & Rate Artisan</Text>
              <Text style={styles.subtitle}>
                {productTitle} • {artisanName}
              </Text>
            </View>
            <TouchableOpacity
              testID="close-review-modal-btn"
              style={styles.closeBtn}
              onPress={onClose}
            >
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Verified Purchase Badge */}
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedIcon}>🛡️</Text>
            <Text style={styles.verifiedText}>Verified Delivered Purchase</Text>
          </View>

          {/* 1-5 Star Rating Picker */}
          <Text style={styles.label}>Select Rating</Text>
          <View style={styles.starRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity
                key={star}
                testID={`star-rating-${star}`}
                style={styles.starBtn}
                onPress={() => handleSelectStar(star)}
              >
                <Text style={[styles.starIcon, star <= rating ? styles.starFilled : styles.starEmpty]}>
                  ★
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Comment Box */}
          <Text style={styles.label}>Your Review & Feedback</Text>
          <TextInput
            testID="review-comment-input"
            style={styles.commentInput}
            value={comment}
            onChangeText={setComment}
            multiline
            numberOfLines={4}
            placeholder="Share thoughts on craftsmanship, packaging, durability and fidelity..."
            placeholderTextColor={COLORS.textMuted}
          />

          {/* Action Buttons */}
          <View style={styles.actions}>
            <TouchableOpacity
              testID="cancel-review-btn"
              style={styles.cancelBtn}
              onPress={onClose}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="submit-review-btn"
              style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
            >
              <Text style={styles.submitText}>
                {isSubmitting ? 'Posting...' : 'Submit Review'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
  },
  title: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  subtitle: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: SPACING.xs,
  },
  closeText: {
    fontSize: 18,
    color: COLORS.textMuted,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.greenSurface,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    alignSelf: 'flex-start',
    marginBottom: SPACING.md,
    gap: 4,
  },
  verifiedIcon: {
    fontSize: 12,
  },
  verifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.actionGreen,
  },
  label: {
    ...TYPOGRAPHY.label,
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  starRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  starBtn: {
    padding: SPACING.xs,
  },
  starIcon: {
    fontSize: 34,
  },
  starFilled: {
    color: COLORS.turmericYellow,
  },
  starEmpty: {
    color: COLORS.creamBorder,
  },
  commentInput: {
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    minHeight: 90,
    textAlignVertical: 'top',
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    marginBottom: SPACING.lg,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    justifyContent: 'flex-end',
  },
  cancelBtn: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  cancelText: {
    ...TYPOGRAPHY.button,
    color: COLORS.textSecondary,
  },
  submitBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitText: {
    ...TYPOGRAPHY.button,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
});
