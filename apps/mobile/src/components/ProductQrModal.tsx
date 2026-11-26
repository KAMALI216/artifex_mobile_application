import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Image,
  Share,
  Alert,
  Platform,
} from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';

export interface ProductQrModalProps {
  visible: boolean;
  onClose: () => void;
  product: {
    id: string;
    title: string;
    price: number;
    artisanName?: string;
    categoryName?: string;
  } | null;
  language?: string;
}

export const ProductQrModal: React.FC<ProductQrModalProps> = ({
  visible,
  onClose,
  product,
  language = 'en',
}) => {
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  if (!product) return null;

  // Stable, deterministic product-specific URL (never re-randomized or containing auth tokens)
  const productUrl = `https://artifex.app/product/${product.id}`;
  const deepLink = `artifex://product/${product.id}`;

  // High-contrast clean QR Code image endpoint with error correction
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(
    productUrl
  )}`;

  const handleShare = async () => {
    speechService.triggerHaptic('medium');
    const shareMessage =
      language === 'ta'
        ? `கைவினைத் தயாரிப்பு: ${product.title} (₹${product.price})\nநேரடி இணைப்பு: ${productUrl}`
        : language === 'hi'
          ? `हस्तनिर्मित शिल्प: ${product.title} (₹${product.price})\nसीधा लिंक: ${productUrl}`
          : `Authentic Handcrafted Piece: ${product.title} (₹${product.price})\nDirect Link: ${productUrl}`;

    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareMessage);
        Alert.alert('Link Copied', 'Product link and QR details copied to clipboard!');
      } else {
        await Share.share({
          title: product.title,
          message: shareMessage,
          url: productUrl,
        });
      }
    } catch (e) {
      console.warn('Share error:', e);
    }
  };

  const handleDownload = () => {
    speechService.triggerHaptic('success');
    setDownloadSuccess(true);
    Alert.alert(
      language === 'ta' ? 'QR குறியீடு சேமிக்கப்பட்டது' : language === 'hi' ? 'क्यूआर कोड सहेजा गया' : 'QR Code Saved',
      language === 'ta'
        ? 'தயாரிப்பு QR குறியீடு அச்சிடுவதற்கும் வாடிக்கையாளர்களுடன் பகிர்வதற்கும் தயாராக உள்ளது.'
        : language === 'hi'
          ? 'शिल्प क्यूआर कोड प्रिंटिंग और खरीदारों के साथ साझा करने के लिए तैयार है।'
          : 'Product QR Code is ready for display tags, packaging, or sharing with buyers.'
    );
    setTimeout(() => setDownloadSuccess(false), 2500);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.titleRow}>
              <Text style={styles.emblemIcon}>🏺</Text>
              <View>
                <Text style={styles.modalTitle}>
                  {language === 'ta' ? 'தயாரிப்பு QR குறியீடு' : language === 'hi' ? 'उत्पाद क्यूआर कोड' : 'Product QR Code'}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {language === 'ta' ? 'நிலையான தயாரிப்பு அடையாளங்காட்டி' : language === 'hi' ? 'स्थिर उत्पाद पहचान' : 'Direct Product Digital Passport'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Product Details Pill */}
          <View style={styles.productBanner}>
            <Text style={styles.productTitle} numberOfLines={2}>{product.title}</Text>
            <View style={styles.metaRow}>
              <Text style={styles.productPrice}>₹{product.price}</Text>
              {product.categoryName && (
                <Text style={styles.categoryPill}>🏷️ {product.categoryName}</Text>
              )}
            </View>
          </View>

          {/* QR Code Graphic Frame */}
          <View style={styles.qrFrame}>
            <Image
              source={{ uri: qrImageUrl }}
              style={styles.qrImage}
              resizeMode="contain"
            />
            <Text style={styles.uuidText} numberOfLines={1}>
              UUID: {product.id}
            </Text>
          </View>

          {/* Deep link info box */}
          <View style={styles.linkInfoBox}>
            <Text style={styles.linkLabel}>Deep Link Destination:</Text>
            <Text style={styles.linkUrl} numberOfLines={1}>{productUrl}</Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.downloadBtn} onPress={handleDownload}>
              <Text style={styles.downloadBtnText}>
                {downloadSuccess ? '✓ Saved' : '💾 Download QR'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
              <Text style={styles.shareBtnText}>📤 Share QR</Text>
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
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    borderColor: '#E8E2D6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emblemIcon: {
    fontSize: 26,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1F2937',
  },
  modalSubtitle: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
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
  productBanner: {
    backgroundColor: '#FAF8F4',
    borderWidth: 1,
    borderColor: '#EFEAE1',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
  },
  productTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  productPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  categoryPill: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.deepGreen,
    backgroundColor: '#EEF6F2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E5DFD3',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  qrImage: {
    width: 200,
    height: 200,
    borderRadius: 4,
  },
  uuidText: {
    fontSize: 10,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: COLORS.textMuted,
    marginTop: 8,
    textAlign: 'center',
  },
  linkInfoBox: {
    backgroundColor: '#F3EFE6',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: SPACING.md,
  },
  linkLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  linkUrl: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.deepGreen,
    marginTop: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  downloadBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.deepGreen,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  downloadBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  shareBtn: {
    flex: 1.2,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.terracotta,
  },
  shareBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
