import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { supabase } from '@/services/supabase';
import { createSafeRealtimeSubscription } from '@/services/realtimeLifecycle';

interface TabOrder {
  id: string;
  orderNumber: string;
  buyerName: string;
  craftTitle: string;
  items: Array<{ title: string; quantity: number; unitPrice: number }>;
  quantity: number;
  totalAmount: number;
  escrowStatus: 'held' | 'milestone_released';
  shippingStatus: 'pending' | 'delivered';
  date: string;
}

export default function OrdersScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';
  const user = useAuthStore((state) => state.user);
  const isGuest = useAuthStore((state) => state.isGuest);

  const [orders, setOrders] = useState<TabOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(!isGuest);

  const demoOrders: TabOrder[] = [
    {
      id: 'demo-101',
      orderNumber: '#ORD-8421',
      buyerName: 'Ethical Living Retail (Mumbai)',
      craftTitle: 'Terracotta Decorative Kalash Set',
      items: [{ title: 'Terracotta Decorative Kalash Set', quantity: 10, unitPrice: 2009 }],
      quantity: 10,
      totalAmount: 20090,
      escrowStatus: 'held',
      shippingStatus: 'pending',
      date: '2026-11-20',
    },
    {
      id: 'demo-102',
      orderNumber: '#ORD-8390',
      buyerName: 'Indie Artisan Exports (Berlin)',
      craftTitle: 'Carved Clay Elephant Figurine',
      items: [{ title: 'Carved Clay Elephant Figurine', quantity: 5, unitPrice: 5070 }],
      quantity: 5,
      totalAmount: 25350,
      escrowStatus: 'milestone_released',
      shippingStatus: 'delivered',
      date: '2026-11-18',
    },
  ];

  const fetchOrders = async () => {
    if (isGuest || !user?.id) {
      setOrders(demoOrders);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('orders')
        .select(`
          id,
          status,
          total,
          created_at,
          buyer:profiles!orders_buyer_id_fkey(full_name),
          order_items(
            id,
            qty,
            unit_price,
            product:products(id, title)
          )
        `)
        .or(`artisan_id.eq.${user.id},buyer_id.eq.${user.id}`)
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Tab orders fetch error:', error.message);
        setOrders([]);
      } else if (data && data.length > 0) {
        const mapped: TabOrder[] = data.map((row: any) => {
          const rawItems = row.order_items || [];
          const mappedItems = rawItems.map((it: any) => {
            const pTitle = it.product?.title;
            const title =
              typeof pTitle === 'object' && pTitle !== null
                ? pTitle[lang] || pTitle.en || Object.values(pTitle)[0] || 'Handcrafted Craft'
                : pTitle || 'Handcrafted Craft';
            return {
              title,
              quantity: it.qty || 1,
              unitPrice: Number(it.unit_price) || 0,
            };
          });

          const firstTitle = mappedItems[0]?.title || 'Handcrafted Craft';
          const summaryTitle =
            mappedItems.length > 1
              ? `${firstTitle} +${mappedItems.length - 1} more`
              : firstTitle;

          const totalQty = rawItems.reduce((acc: number, it: any) => acc + (it.qty || 1), 0);
          const buyerObj = Array.isArray(row.buyer) ? row.buyer[0] : row.buyer;
          const buyerName = buyerObj?.full_name || 'Wholesale Buyer';

          const isDelivered = row.status === 'delivered';

          return {
            id: row.id,
            orderNumber: `#ORD-${row.id.substring(0, 6).toUpperCase()}`,
            buyerName,
            craftTitle: summaryTitle,
            items: mappedItems,
            quantity: totalQty || 1,
            totalAmount: Number(row.total) || 0,
            escrowStatus: isDelivered ? 'milestone_released' : 'held',
            shippingStatus: isDelivered ? 'delivered' : 'pending',
            date: row.created_at ? new Date(row.created_at).toISOString().split('T')[0] : '2026-11-20',
          };
        });

        setOrders(mapped);
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.warn('Unexpected error in Tab orders:', err);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();

    if (isGuest || !user?.id) return;

    const sub = createSafeRealtimeSubscription({
      topic: `orders:tabs:${user.id}`,
      changes: [
        {
          options: {
            event: '*',
            schema: 'public',
            table: 'orders',
          },
          callback: () => {
            fetchOrders();
          },
        },
      ],
      onError: (err) => {
        console.warn('[tabs/orders] Realtime subscription error:', err?.message || err);
      },
    });

    return () => {
      sub.unsubscribe();
    };
  }, [user?.id, isGuest]);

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

      {isGuest && (
        <View style={styles.guestBanner}>
          <Text style={styles.guestBannerText}>
            🌟 {lang === 'ta' ? 'டெமோ ஆர்டர்கள் காட்சி' : lang === 'hi' ? 'डेमो ऑर्डर पूर्वावलोकन' : 'Guest Demo Orders Preview'}
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={COLORS.terracotta || '#C2410C'} />
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>📦</Text>
          <Text style={styles.emptyTitle}>
            {lang === 'ta' ? 'ஆர்டர்கள் எதுவும் இல்லை' : lang === 'hi' ? 'कोई ऑर्डर नहीं मिला' : 'No orders yet'}
          </Text>
          <Text style={styles.emptySub}>
            {lang === 'ta'
              ? 'உண்மையான ஆர்டர்கள் வரும் போது இங்கு தோன்றும்.'
              : lang === 'hi'
              ? 'ऑर्डर आने पर वे यहाँ दिखाई देंगे।'
              : 'Orders placed on the marketplace will appear here with live escrow tracking.'}
          </Text>
        </View>
      ) : (
        orders.map((order) => {
          const isDelivered = order.shippingStatus === 'delivered';
          return (
            <View key={order.id} style={styles.orderCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.orderId}>{order.orderNumber || order.id}</Text>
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

              {order.items.length > 1 && (
                <View style={styles.multiItemsRow}>
                  {order.items.map((it, idx) => (
                    <Text key={idx} style={styles.multiItemText}>
                      • {it.title} ({it.quantity} units)
                    </Text>
                  ))}
                </View>
              )}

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
        })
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
  guestBanner: {
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#FFE082',
    borderRadius: RADIUS.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  guestBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8D6E63',
  },
  loadingBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIcon: {
    fontSize: 36,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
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
  multiItemsRow: {
    backgroundColor: '#FAF6EE',
    padding: 8,
    borderRadius: RADIUS.xs,
    marginBottom: 8,
  },
  multiItemText: {
    fontSize: 12,
    color: COLORS.textSecondary,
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
