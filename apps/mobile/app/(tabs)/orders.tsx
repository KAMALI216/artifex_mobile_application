import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';

export default function OrdersScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';

  const mockOrders = [
    {
      id: 'ORD-101',
      buyerName: 'Ethical Living Retail (Mumbai)',
      craftTitle: 'Madhubani Tree of Life Stole',
      quantity: 10,
      totalAmount: 20090,
      escrowStatus: 'held',
      shippingStatus: 'pending',
      date: '2026-10-26',
    },
    {
      id: 'ORD-102',
      buyerName: 'Indie Artisan Exports (Berlin)',
      craftTitle: 'Channapatna Wooden Stacking Rings',
      quantity: 50,
      totalAmount: 25350,
      escrowStatus: 'milestone_released',
      shippingStatus: 'delivered',
      date: '2026-10-22',
    },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.header}>📦 {t('orders', { ns: 'artisan' })} & Escrow</Text>
      <Text style={styles.subtext}>
        {lang === 'ta'
          ? 'பாதுகாக்கப்பட்ட கட்டணங்கள் மற்றும் எஸ்க்ரோ மைல்கற்கள்'
          : lang === 'hi'
          ? 'सुरक्षित भुगतान और एस्क्रो माइलस्टोन'
          : 'Secured Buyer Funds & Milestone Protection'}
      </Text>

      {mockOrders.map((order) => {
        const isDelivered = order.shippingStatus === 'delivered';
        return (
          <View key={order.id} style={styles.orderCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.orderId}>{order.id}</Text>
              <View
                style={[
                  styles.badge,
                  isDelivered ? styles.badgeSuccess : styles.badgeHeld,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    isDelivered ? styles.textSuccess : styles.textHeld,
                  ]}
                >
                  {isDelivered
                    ? (lang === 'ta' ? '✓ விடுவிக்கப்பட்டது' : lang === 'hi' ? '✓ धन जारी' : '✓ Funds Released')
                    : (lang === 'ta' ? '🔒 எஸ்க்ரோவில்' : lang === 'hi' ? '🔒 सुरक्षित' : '🔒 In Escrow')}
                </Text>
              </View>
            </View>

            <Text style={styles.craftTitle}>{order.craftTitle}</Text>
            <Text style={styles.buyerName}>
              {lang === 'ta' ? 'வாங்குபவர்: ' : lang === 'hi' ? 'खरीदार: ' : 'Buyer: '}
              {order.buyerName}
            </Text>

            <View style={styles.detailsRow}>
              <Text style={styles.detailItem}>
                {lang === 'ta' ? `அளவு: ${order.quantity} அலகுகள்` : lang === 'hi' ? `संख्या: ${order.quantity} नग` : `Quantity: ${order.quantity} units`}
              </Text>
              <Text style={styles.amount}>₹{order.totalAmount.toLocaleString('en-IN')}</Text>
            </View>

            <View style={styles.statusBar}>
              <Text style={styles.statusLabel}>
                {lang === 'ta' ? 'நிலை: ' : lang === 'hi' ? 'स्थिति: ' : 'Status: '}
                {order.shippingStatus === 'delivered'
                  ? (lang === 'ta' ? 'டெலிவரி செய்யப்பட்டது' : lang === 'hi' ? 'पहुंचा दिया गया' : 'Delivered')
                  : (lang === 'ta' ? 'அனுப்பத் தயார்' : lang === 'hi' ? 'भेजने के लिए तैयार' : 'Ready to Ship')}
              </Text>
            </View>
          </View>
        );
      })}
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
    gap: SPACING.md,
  },
  header: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '900',
  },
  subtext: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginBottom: SPACING.sm,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  orderId: {
    color: COLORS.primaryLight,
    fontWeight: '800',
    fontSize: 14,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  badgeSuccess: {
    backgroundColor: COLORS.actionGreenLight,
  },
  badgeHeld: {
    backgroundColor: COLORS.actionAmberLight,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  textSuccess: {
    color: COLORS.actionGreen,
  },
  textHeld: {
    color: COLORS.actionAmber,
  },
  craftTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    marginTop: 2,
  },
  buyerName: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginBottom: SPACING.sm,
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: SPACING.xs,
  },
  detailItem: {
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  amount: {
    color: COLORS.turmeric,
    fontSize: 18,
    fontWeight: '800',
  },
  statusBar: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  statusLabel: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
});
