import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { StatusTimeline } from '@/components/StatusTimeline';
import { Button } from '@/components/Button';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Toast } from '@/components/Toast';

interface ArtisanOrder {
  id: string;
  orderNumber: string;
  itemTitle: string;
  buyerName: string;
  quantity: number;
  totalAmount: number;
  status: 'enquiry' | 'confirmed' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered';
  paymentStatus: string;
  dueDate: string;
}

export default function ArtisanOrdersScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';

  const initialOrders: ArtisanOrder[] = [
    {
      id: 'ord-101',
      orderNumber: '#ORD-8421',
      itemTitle:
        selectedLanguage === 'ta'
          ? 'அலங்கார டெரகோட்டா கலச தொகுப்பு'
          : selectedLanguage === 'hi'
          ? 'टेराकोटा सजावटी कलश सेट'
          : 'Decorative Terracotta Kalash Set',
      buyerName:
        selectedLanguage === 'ta'
          ? 'கைவினை எம்போரியம், புது தில்லி'
          : selectedLanguage === 'hi'
          ? 'हस्तशिल्प एम्पोरियम, नई दिल्ली'
          : 'Handicraft Emporium, New Delhi',
      quantity: 10,
      totalAmount: 18500,
      status: 'in_production',
      paymentStatus:
        selectedLanguage === 'ta'
          ? 'எஸ்க்ரோவில் பாதுகாப்பானது (₹9,250 முன்பணம்)'
          : selectedLanguage === 'hi'
          ? 'एस्क्रो में सुरक्षित (₹9,250 एडवांस जमा)'
          : 'Escrow Secured (₹9,250 Advance Paid)',
      dueDate: '25 Nov 2026',
    },
    {
      id: 'ord-102',
      orderNumber: '#ORD-8390',
      itemTitle:
        selectedLanguage === 'ta'
          ? 'செதுக்கப்பட்ட களிமண் யானை சிற்பம்'
          : selectedLanguage === 'hi'
          ? 'नक्काशीदार मिट्टी के हाथी'
          : 'Carved Clay Elephant Figurine',
      buyerName:
        selectedLanguage === 'ta'
          ? 'குளோபல் கிராஃப்ட்ஸ் எக்ஸ்போர்ட், மும்பை'
          : selectedLanguage === 'hi'
          ? 'ग्लोबल क्राफ्ट्स एक्सपोर्ट, मुंबई'
          : 'Global Crafts Export, Mumbai',
      quantity: 5,
      totalAmount: 16000,
      status: 'ready_to_ship',
      paymentStatus:
        selectedLanguage === 'ta'
          ? 'முழு தொகையும் எஸ்க்ரோவில் பாதுகாப்பானது'
          : selectedLanguage === 'hi'
          ? 'पूरा भुगतान एस्क्रो में जमा'
          : 'Full Payment Secured in Escrow',
      dueDate: '20 Nov 2026',
    },
  ];

  const [orders, setOrders] = useState<ArtisanOrder[]>(initialOrders);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('ord-101');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || orders[0];

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'ஆர்டர்கள் மேலாண்மை. உங்கள் தயாரிப்பு நிலையை மாற்றவும், பணம் செலுத்தும் விவரங்களை இங்கே சரிபார்க்கவும்.'
      : selectedLanguage === 'hi'
      ? 'कारीगर ऑर्डर प्रबंधन। यहाँ आप अपने सभी चालू ऑर्डर, उनकी प्रगति, और भुगतान की स्थिति देख सकते हैं।'
      : 'Artisan order management. View production milestones, track fulfillment, and monitor escrow-secured payments.';

  const handleAdvanceStatus = (orderId: string) => {
    speechService.triggerHaptic('success');
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const nextStatus = ord.status === 'in_production' ? 'ready_to_ship' : 'shipped';
          return { ...ord, status: nextStatus };
        }
        return ord;
      })
    );

    const toastMsg =
      selectedLanguage === 'ta'
        ? 'ஆர்டர் நிலை அடுத்த கட்டத்திற்கு மாற்றப்பட்டது! ✓'
        : selectedLanguage === 'hi'
        ? 'ऑर्डर की स्थिति आगे बढ़ा दी गई है! ✓'
        : 'Order status advanced successfully! ✓';
    setToastMessage(toastMsg);

    const speechMsg =
      selectedLanguage === 'ta'
        ? 'ஆர்டர் நிலை வெற்றிகரமாக புதுப்பிக்கப்பட்டது'
        : selectedLanguage === 'hi'
        ? 'ऑर्डर की स्थिति सफलतापूर्वक अपडेट हो गई'
        : 'Order status updated successfully';
    speechService.speak(speechMsg, selectedLanguage);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {toastMessage && (
        <Toast
          message={toastMessage}
          type="success"
          onDismiss={() => setToastMessage(null)}
        />
      )}

      {/* Header and Voice Narration */}
      <View style={styles.topBar}>
        <Text style={styles.orderCountBadge}>
          {selectedLanguage === 'ta'
            ? `${orders.length} செயலில் உள்ள ஆர்டர்கள்`
            : selectedLanguage === 'hi'
            ? `${orders.length} सक्रिय ऑर्डर`
            : `${orders.length} Active Orders`}
        </Text>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Order Selector Chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
        {orders.map((ord) => {
          const isSelected = ord.id === selectedOrderId;
          return (
            <TouchableOpacity
              key={ord.id}
              style={[styles.orderChip, isSelected && styles.orderChipActive]}
              onPress={() => setSelectedOrderId(ord.id)}
            >
              <Text style={[styles.orderChipText, isSelected && styles.orderChipTextActive]}>
                {ord.orderNumber} ({formatCurrency(ord.totalAmount, selectedLanguage)})
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Active Order Card */}
      <View style={styles.orderSummaryCard}>
        <View style={styles.summaryHeader}>
          <View>
            <Text style={styles.orderNum}>{selectedOrder.orderNumber}</Text>
            <Text style={styles.itemTitle}>{selectedOrder.itemTitle}</Text>
          </View>
          <Text style={styles.totalPrice}>
            {formatCurrency(selectedOrder.totalAmount, selectedLanguage)}
          </Text>
        </View>

        <View style={styles.buyerBox}>
          <Text style={styles.buyerLabel}>
            {selectedLanguage === 'ta' ? 'வாங்குபவர்: ' : selectedLanguage === 'hi' ? 'खरीदार: ' : 'Buyer: '}
          </Text>
          <Text style={styles.buyerName}>{selectedOrder.buyerName}</Text>
          <Text style={styles.paymentInfo}>🛡️ {selectedOrder.paymentStatus}</Text>
        </View>

        <View style={styles.qtyRow}>
          <Text style={styles.qtyText}>
            {selectedLanguage === 'ta'
              ? `அளவு: ${selectedOrder.quantity} அலகுகள்`
              : selectedLanguage === 'hi'
              ? `मात्रा: ${selectedOrder.quantity} नग`
              : `Quantity: ${selectedOrder.quantity} units`}
          </Text>
          <Text style={styles.dueText}>
            {selectedLanguage === 'ta'
              ? `இறுதி தேதி: ${selectedOrder.dueDate}`
              : selectedLanguage === 'hi'
              ? `तैयारी की अंतिम तिथि: ${selectedOrder.dueDate}`
              : `Due Date: ${selectedOrder.dueDate}`}
          </Text>
        </View>
      </View>

      {/* Timeline Section */}
      <Text style={styles.timelineHeading}>
        {selectedLanguage === 'ta'
          ? 'உற்பத்தி & விநியோக மைல்கற்கள்'
          : selectedLanguage === 'hi'
          ? 'उत्पादन व डिलीवरी स्थिति'
          : 'Production & Delivery Milestones'}
      </Text>
      <StatusTimeline
        currentStatus={selectedOrder.status}
        languageCode={selectedLanguage}
      />

      {/* Next Step Action Button */}
      {selectedOrder.status === 'in_production' && (
        <View style={styles.actionSection}>
          <Button
            title={
              selectedLanguage === 'ta'
                ? 'பேக்கிங் தயாராக குறிக்கவும் 📦'
                : selectedLanguage === 'hi'
                ? 'पैकिंग तैयार मार्क करें 📦'
                : 'Mark Ready to Ship 📦'
            }
            variant="green"
            size="large"
            onPress={() => handleAdvanceStatus(selectedOrder.id)}
            accessibilityLabel="Mark order ready to ship"
          />
        </View>
      )}

      {selectedOrder.status === 'ready_to_ship' && (
        <View style={styles.actionSection}>
          <Button
            title={
              selectedLanguage === 'ta'
                ? 'விநியோகத்திற்கு அனுப்பப்பட்டது 🚚'
                : selectedLanguage === 'hi'
                ? 'लॉजिस्टिक्स को सौंपें 🚚'
                : 'Handover to Logistics 🚚'
            }
            variant="primary"
            size="large"
            onPress={() => handleAdvanceStatus(selectedOrder.id)}
            accessibilityLabel="Mark order shipped"
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  orderCountBadge: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  chipsRow: {
    marginBottom: SPACING.md,
  },
  orderChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: SPACING.sm,
  },
  orderChipActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracottaDark,
  },
  orderChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  orderChipTextActive: {
    color: COLORS.textInverse,
  },
  orderSummaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
  },
  orderNum: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  totalPrice: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  buyerBox: {
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginVertical: SPACING.xs,
  },
  buyerLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  buyerName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  paymentInfo: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '600',
    marginTop: 2,
  },
  qtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  qtyText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  dueText: {
    fontSize: 12,
    color: COLORS.actionAmber,
    fontWeight: '700',
  },
  timelineHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginVertical: SPACING.xs,
  },
  actionSection: {
    marginTop: SPACING.md,
  },
});
