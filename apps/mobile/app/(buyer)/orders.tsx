import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { StatusTimeline } from '@/components/StatusTimeline';
import { Button } from '@/components/Button';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Toast } from '@/components/Toast';

export default function BuyerOrdersScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const order = {
    orderNumber: '#ORD-8421',
    itemTitle:
      selectedLanguage === 'ta'
        ? 'அலங்கார டெரகோட்டா கலச தொகுப்பு'
        : selectedLanguage === 'hi'
        ? 'टेराकोटा सजावटी कलश सेट'
        : 'Decorative Terracotta Kalash Set',
    artisanName:
      selectedLanguage === 'ta'
        ? 'ராமேஸ்வர் குமார் • கோரக்பூர் GI கிளஸ்டர்'
        : selectedLanguage === 'hi'
        ? 'रामेश्वर कुमार • गोरखपुर GI क्लस्टर'
        : 'Rameshwar Kumar • Gorakhpur GI Cluster',
    quantity: 10,
    totalAmount: 18500,
    status: 'in_production',
    escrowDeposit: 18500,
    deliveryDate: '28 Nov 2026',
  };

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'வாங்குபவர் ஆர்டர்கள் கண்காணிப்பு. உங்கள் தொகை எஸ்க்ரோவில் பாதுகாப்பாக உள்ளது. தயாரிப்பு முடிந்ததும் சரிபார்த்து தொகையை விடுவிக்கலாம்.'
      : selectedLanguage === 'hi'
      ? 'खरीद ऑर्डर ट्रैकिंग। आपका पूरा भुगतान सुरक्षित एस्क्रो में सुरक्षित है। शिल्प प्राप्त होने और गुणवत्ता जांच के बाद ही कारीगर को भुगतान जारी होगा।'
      : 'Buyer order tracking. Funds are held in escrow and will be released only after delivery inspection.';

  const handleConfirmReceipt = () => {
    speechService.triggerHaptic('success');
    const toastMsg =
      selectedLanguage === 'ta'
        ? 'பணம் கைவினைஞரின் கணக்கிற்கு மாற்றப்பட்டது! ✓'
        : selectedLanguage === 'hi'
        ? 'भुगतान कारीगर के खाते में स्थानांतरित कर दिया गया है! ✓'
        : 'Payment released to artisan escrow account! ✓';
    setToastMessage(toastMsg);

    const speechMsg =
      selectedLanguage === 'ta'
        ? 'பணம் கைவினைஞருக்கு விடுவிக்கப்பட்டது'
        : selectedLanguage === 'hi'
        ? 'भुगतान कारीगर को जारी कर दिया गया है'
        : 'Payment released to artisan';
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

      <View style={styles.topBar}>
        <Text style={styles.escrowShield}>
          {selectedLanguage === 'ta'
            ? '🛡️ 100% பாதுகாப்பான எஸ்க்ரோ'
            : selectedLanguage === 'hi'
            ? '🛡️ 100% सुरक्षित एस्क्रो'
            : '🛡️ 100% Escrow Protected'}
        </Text>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Main Order Card */}
      <View style={styles.orderCard}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.orderNum}>{order.orderNumber}</Text>
            <Text style={styles.title}>{order.itemTitle}</Text>
          </View>
          <Text style={styles.price}>{formatCurrency(order.totalAmount, selectedLanguage)}</Text>
        </View>

        <Text style={styles.artisanSub}>
          {selectedLanguage === 'ta' ? 'கைவினைஞர்: ' : selectedLanguage === 'hi' ? 'कलाकार: ' : 'Artisan: '}
          {order.artisanName}
        </Text>

        <View style={styles.escrowBox}>
          <Text style={styles.escrowText}>
            {selectedLanguage === 'ta'
              ? '🔒 ₹18,500 எஸ்க்ரோவில் பாதுகாப்பாக உள்ளது. பொருட்கள் கிடைத்ததும் ஒப்புதல் அளிக்கவும்.'
              : selectedLanguage === 'hi'
              ? '🔒 ₹18,500 एस्क्रो में लॉक है। माल मिलने पर संतुष्टि की पुष्टि करें।'
              : '🔒 ₹18,500 held securely in escrow until delivery confirmation.'}
          </Text>
        </View>
      </View>

      {/* Milestone Tracking */}
      <Text style={styles.sectionHeading}>
        {selectedLanguage === 'ta'
          ? 'ஆர்டர் நிறைவேற்ற நிலை'
          : selectedLanguage === 'hi'
          ? 'ऑर्डर पूर्ति प्रगति'
          : 'Order Fulfillment Progress'}
      </Text>
      <StatusTimeline currentStatus={order.status} languageCode={selectedLanguage} />

      <View style={styles.actionSection}>
        <Button
          title={
            selectedLanguage === 'ta'
              ? 'பொருட்கள் கிடைத்தன & தொகையை விடுவிக்கவும் 🤝'
              : selectedLanguage === 'hi'
              ? 'सामग्री प्राप्त हुई व भुगतान जारी करें 🤝'
              : 'Confirm Delivery & Release Escrow 🤝'
          }
          variant="green"
          size="large"
          onPress={handleConfirmReceipt}
          accessibilityLabel="Confirm delivery and release escrow payment"
        />
      </View>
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
  escrowShield: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  orderNum: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  price: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.deepGreen,
  },
  artisanSub: {
    fontSize: 13,
    color: COLORS.terracottaDark,
    fontWeight: '600',
    marginTop: 4,
  },
  escrowBox: {
    backgroundColor: COLORS.greenSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginTop: SPACING.sm,
  },
  escrowText: {
    fontSize: 12,
    color: COLORS.deepGreenDark,
    fontWeight: '700',
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginVertical: SPACING.xs,
  },
  actionSection: {
    marginTop: SPACING.lg,
  },
});
