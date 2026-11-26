import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { TextFreeButton } from '@/components/TextFreeButton';
import { supabase } from '@/services/supabase';
import { resolveProductImages } from '@/services/storageImageResolver';

interface RecentOrder {
  id: string;
  orderNumber: string;
  buyerName: string;
  amount: number;
  status: string;
  statusLabel: string;
  expectedDelivery: string;
  createdAt: string;
}

interface OrderStatusCounts {
  enquiry: number;
  negotiation: number;
  confirmed: number;
  in_production: number;
  ready_to_ship: number;
  shipped: number;
  delivered: number;
  cancelled: number;
}

export default function ArtisanHomeScreen() {
  const { t } = useTranslation(['artisan', 'common']);
  const profile = useAuthStore((state) => state.profile);
  const user = useAuthStore((state) => state.user);
  const isGuest = useAuthStore((state) => state.isGuest);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const signOut = useAuthStore((state) => state.signOut);

  const [loading, setLoading] = useState(false);

  // 6 Primary Dashboard Metrics
  const [totalSales, setTotalSales] = useState<number>(0);
  const [publishedProductsCount, setPublishedProductsCount] = useState<number>(0);
  const [activeOrdersCount, setActiveOrdersCount] = useState<number>(0);
  const [ordersInProductionCount, setOrdersInProductionCount] = useState<number>(0);
  const [pendingOrdersCount, setPendingOrdersCount] = useState<number>(0);
  const [totalProductsCount, setTotalProductsCount] = useState<number>(0);

  // Additional Breakdowns & Recent Activity
  const [deliveredOrdersCount, setDeliveredOrdersCount] = useState<number>(0);
  const [orderStatusCounts, setOrderStatusCounts] = useState<OrderStatusCounts>({
    enquiry: 0,
    negotiation: 0,
    confirmed: 0,
    in_production: 0,
    ready_to_ship: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
  });
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);

  const artisanName = profile?.full_name || (user?.user_metadata as any)?.full_name || (isGuest ? 'Demo Maker' : 'Artisan');
  const clusterTag = profile?.craft_cluster || (profile?.district && profile?.state ? `${profile.district}, ${profile.state}` : profile?.state || (isGuest ? 'Craft Exploration Studio' : 'Artisan Cluster'));

  const getOrderStatusLabel = (status: string) => {
    switch (status) {
      case 'in_production':
        return selectedLanguage === 'ta' ? 'உற்பத்தியில்' : selectedLanguage === 'hi' ? 'निर्माण जारी' : 'In Production';
      case 'confirmed':
        return selectedLanguage === 'ta' ? 'உறுதியானது' : selectedLanguage === 'hi' ? 'पुष्टीकृत' : 'Confirmed';
      case 'ready_to_ship':
        return selectedLanguage === 'ta' ? 'அனுப்பத் தயார்' : selectedLanguage === 'hi' ? 'भेजने को तैयार' : 'Ready to Ship';
      case 'shipped':
        return selectedLanguage === 'ta' ? 'அனுப்பப்பட்டது' : selectedLanguage === 'hi' ? 'भेज दिया गया' : 'Shipped';
      case 'delivered':
        return selectedLanguage === 'ta' ? 'விநியோகிக்கப்பட்டது' : selectedLanguage === 'hi' ? 'वितरित' : 'Delivered';
      case 'enquiry':
        return selectedLanguage === 'ta' ? 'விசாரணை' : selectedLanguage === 'hi' ? 'पूछताछ' : 'Enquiry';
      case 'negotiation':
        return selectedLanguage === 'ta' ? 'பேச்சுவார்த்தை' : selectedLanguage === 'hi' ? 'बातचीत' : 'Negotiation';
      case 'cancelled':
        return selectedLanguage === 'ta' ? 'ரத்து செய்யப்பட்டது' : selectedLanguage === 'hi' ? 'रद्द' : 'Cancelled';
      default:
        return status.toUpperCase();
    }
  };

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;

    let isMounted = true;
    async function loadArtisanDashboardData() {
      setLoading(true);
      try {
        // 1. Fetch Orders belonging to authenticated artisan
        const { data: orderData, error: orderErr } = await supabase
          .from('orders')
          .select(`
            id,
            status,
            total,
            created_at,
            expected_delivery,
            buyer:profiles!orders_buyer_id_fkey(full_name)
          `)
          .eq('artisan_id', userId)
          .order('created_at', { ascending: false });

        // 2. Fetch Products belonging to authenticated artisan (counts only)
        const { data: prodData, error: prodErr } = await supabase
          .from('products')
          .select('id, status')
          .eq('artisan_id', userId);

        if (!isMounted) return;

        // Process Orders Metrics
        if (!orderErr && orderData) {
          const counts: OrderStatusCounts = {
            enquiry: 0,
            negotiation: 0,
            confirmed: 0,
            in_production: 0,
            ready_to_ship: 0,
            shipped: 0,
            delivered: 0,
            cancelled: 0,
          };

          let eligibleSales = 0;
          for (const o of orderData) {
            const st = (o.status || '').toLowerCase() as keyof OrderStatusCounts;
            if (counts[st] !== undefined) {
              counts[st]++;
            }

            // Eligible sales: non-cancelled, non-enquiry confirmed lifecycle
            if (['confirmed', 'in_production', 'ready_to_ship', 'shipped', 'delivered'].includes(st)) {
              eligibleSales += Number(o.total) || 0;
            }
          }

          setTotalSales(eligibleSales);
          setOrderStatusCounts(counts);

          // Active orders: confirmed, in_production, ready_to_ship, shipped
          const active = counts.confirmed + counts.in_production + counts.ready_to_ship + counts.shipped;
          setActiveOrdersCount(active);

          // In production
          setOrdersInProductionCount(counts.in_production);

          // Pending orders awaiting confirmation: enquiry, negotiation
          setPendingOrdersCount(counts.enquiry + counts.negotiation);

          // Delivered orders
          setDeliveredOrdersCount(counts.delivered);

          // Format Recent Orders: strictly latest 3 orders sorted by created_at descending
          const formattedRecentOrders: RecentOrder[] = orderData.slice(0, 3).map((o: any) => {
            const buyerObj = Array.isArray(o.buyer) ? o.buyer[0] : o.buyer;
            const buyerName = buyerObj?.full_name || 'Wholesale Buyer';
            return {
              id: o.id,
              orderNumber: `ORD-${o.id.substring(0, 6).toUpperCase()}`,
              buyerName,
              amount: Number(o.total) || 0,
              status: o.status,
              statusLabel: getOrderStatusLabel(o.status),
              expectedDelivery: o.expected_delivery ? String(o.expected_delivery) : 'Standard',
              createdAt: o.created_at ? new Date(o.created_at).toLocaleDateString() : '',
            };
          });
          setRecentOrders(formattedRecentOrders);
        } else {
          setTotalSales(0);
          setActiveOrdersCount(0);
          setOrdersInProductionCount(0);
          setPendingOrdersCount(0);
          setDeliveredOrdersCount(0);
          setRecentOrders([]);
        }

        // Process Products Metrics
        if (!prodErr && prodData) {
          setTotalProductsCount(prodData.length);
          const published = prodData.filter((p: any) => p.status === 'published');
          setPublishedProductsCount(published.length);
        } else {
          setTotalProductsCount(0);
          setPublishedProductsCount(0);
        }
      } catch (err) {
        console.warn('Error loading artisan dashboard metrics:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadArtisanDashboardData();
    return () => {
      isMounted = false;
    };
  }, [user?.id, isGuest, selectedLanguage]);

  const screenSpeechText =
    selectedLanguage === 'ta'
      ? `வணக்கம் ${artisanName}. உங்கள் கைவினைஞர் முகப்புப் பக்கம். மொத்த விற்பனை ${formatCurrency(totalSales, selectedLanguage)}, வெளியிடப்பட்ட தயாரிப்புகள் ${publishedProductsCount}, மற்றும் உற்பத்தியில் ${ordersInProductionCount} ஆர்டர்கள் உள்ளன.`
      : selectedLanguage === 'hi'
      ? `नमस्ते ${artisanName} जी। आपके कारीगर डैशबोर्ड में आपका स्वागत है। कुल बिक्री ${formatCurrency(totalSales, selectedLanguage)}, प्रकाशित शिल्प ${publishedProductsCount}, और निर्माण में ${ordersInProductionCount} ऑर्डर हैं।`
      : `Welcome ${artisanName}. Your artisan dashboard reports ${formatCurrency(totalSales, selectedLanguage)} in eligible sales, ${publishedProductsCount} published crafts, and ${ordersInProductionCount} orders in production.`;

  const handleLaunchStudio = () => {
    speechService.triggerHaptic('medium');
    router.push('/(artisan)/add-product');
  };

  const handleViewOrders = () => {
    speechService.triggerHaptic('light');
    router.push('/(artisan)/orders');
  };

  const handleViewProducts = () => {
    speechService.triggerHaptic('light');
    router.push('/(artisan)/products');
  };

  const handleSignOut = async () => {
    speechService.triggerHaptic('warning');
    await signOut();
    router.replace('/(auth)/language');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Welcome Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.welcomeTextCol}
          activeOpacity={0.8}
          onPress={() => router.push('/(artisan)/profile')}
          accessibilityLabel="Open artisan profile"
        >
          <Text style={styles.welcomeGreeting}>{t('greeting', { ns: 'artisan' })}</Text>
          <Text style={styles.artisanName}>{artisanName}</Text>
          <Text style={styles.clusterTag}>📍 {clusterTag}</Text>
          <Text style={styles.profileLinkText}>
            👤 {selectedLanguage === 'ta' ? 'சுயவிவரம் காண்க' : selectedLanguage === 'hi' ? 'प्रोफ़ाइल देखें' : 'View Profile'} →
          </Text>
        </TouchableOpacity>

        <View style={styles.topBarActions}>
          <SpeakScreenButton textToSpeak={screenSpeechText} variant="header" />
          <TouchableOpacity
            style={styles.quickSignOutBtn}
            onPress={handleSignOut}
            accessibilityLabel="Sign out of account"
          >
            <Text style={styles.quickSignOutText}>
              🚪 {selectedLanguage === 'ta' ? 'வெளியேறு' : selectedLanguage === 'hi' ? 'लॉग आउट' : 'Sign Out'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Guest Mode Indicator */}
      {isGuest && (
        <View style={styles.guestBanner}>
          <Text style={styles.guestBannerText}>
            🌟 {selectedLanguage === 'ta' ? 'விருந்தினர் தயாரிப்பாளர் டெமோ' : selectedLanguage === 'hi' ? 'अतिथि कारीगर पूर्वावलोकन' : 'Guest Maker Demo Mode'}
          </Text>
        </View>
      )}

      {/* Prominent Quick Action: Launch AI Craft Studio */}
      <View style={styles.studioHeroCard}>
        <View style={styles.studioHeader}>
          <View style={styles.aiBadge}>
            <Text style={styles.aiBadgeText}>{t('aiStudioBadge', { ns: 'artisan' })}</Text>
          </View>
          <Text style={styles.speedBadge}>{t('speedBadge', { ns: 'artisan' })}</Text>
        </View>

        <Text style={styles.studioTitle}>{t('startStudio', { ns: 'artisan' })}</Text>
        <Text style={styles.studioDesc}>{t('studioDesc', { ns: 'artisan' })}</Text>

        <View style={styles.studioBtnWrapper}>
          <TextFreeButton
            label={t('launchStudioBtn', { ns: 'artisan' })}
            icon="📸"
            colorCue="green"
            size="large"
            audioPrompt={selectedLanguage === 'ta' ? 'கேமராவைத் திறக்கவும். உங்கள் கைவினைப் பொருளைப் படம் எடுத்து குரலில் விவரிக்கவும்.' : selectedLanguage === 'hi' ? 'कैमरा खोलें। अपने शिल्प की तस्वीर लें और बोलकर विवरण दें।' : 'Open camera. Photograph your craft and speak your heritage story.'}
            language={selectedLanguage}
            onPress={handleLaunchStudio}
          />
        </View>
      </View>

      {/* 6 Database Metric Stat Cards */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>
          📊 {selectedLanguage === 'ta' ? 'வணிக அளவீடுகள்' : selectedLanguage === 'hi' ? 'व्यापार मेट्रिक्स' : 'Business Metrics'}
        </Text>
        {loading && <ActivityIndicator size="small" color={COLORS.terracotta} />}
      </View>

      <View style={styles.statsGrid}>
        {/* 1. Total Sales */}
        <TouchableOpacity
          style={[styles.statCard, styles.statCardSales]}
          onPress={() => {
            speechService.triggerHaptic('light');
            speechService.speak(
              selectedLanguage === 'ta'
                ? `மொத்த விற்பனை: ${formatCurrency(totalSales, selectedLanguage)}`
                : selectedLanguage === 'hi'
                ? `कुल बिक्री: ${formatCurrency(totalSales, selectedLanguage)}`
                : `Total sales: ${formatCurrency(totalSales, selectedLanguage)}`,
              selectedLanguage
            );
          }}
          accessibilityLabel={`Total Sales ${totalSales} rupees`}
        >
          <Text style={styles.statIcon}>💰</Text>
          <Text style={[styles.statValue, styles.statValueSales]}>{formatCurrency(totalSales, selectedLanguage)}</Text>
          <Text style={styles.statLabel}>{selectedLanguage === 'ta' ? 'மொத்த விற்பனை' : selectedLanguage === 'hi' ? 'कुल बिक्री' : 'Total Sales'}</Text>
        </TouchableOpacity>

        {/* 2. Published Products */}
        <TouchableOpacity
          style={styles.statCard}
          onPress={handleViewProducts}
          accessibilityLabel={`${publishedProductsCount} published crafts`}
        >
          <Text style={styles.statIcon}>🏺</Text>
          <Text style={styles.statValue}>{publishedProductsCount}</Text>
          <Text style={styles.statLabel}>{selectedLanguage === 'ta' ? 'வெளியிடப்பட்டவை' : selectedLanguage === 'hi' ? 'प्रकाशित शिल्प' : 'Published Products'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsGrid}>
        {/* 3. Active Orders */}
        <TouchableOpacity
          style={[styles.statCard, styles.statCardAccent]}
          onPress={handleViewOrders}
          accessibilityLabel={`${activeOrdersCount} active orders`}
        >
          <Text style={styles.statIcon}>📦</Text>
          <Text style={[styles.statValue, styles.statValueAccent]}>{activeOrdersCount}</Text>
          <Text style={styles.statLabel}>{selectedLanguage === 'ta' ? 'செயலில் உள்ள ஆர்டர்கள்' : selectedLanguage === 'hi' ? 'सक्रिय ऑर्डर' : 'Active Orders'}</Text>
        </TouchableOpacity>

        {/* 4. Orders in Production */}
        <TouchableOpacity
          style={styles.statCard}
          onPress={handleViewOrders}
          accessibilityLabel={`${ordersInProductionCount} in production`}
        >
          <Text style={styles.statIcon}>🔨</Text>
          <Text style={styles.statValue}>{ordersInProductionCount}</Text>
          <Text style={styles.statLabel}>{selectedLanguage === 'ta' ? 'உற்பத்தியில் உள்ளவை' : selectedLanguage === 'hi' ? 'निर्माण में' : 'Orders in Production'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsGrid}>
        {/* 5. Pending Orders */}
        <TouchableOpacity
          style={styles.statCard}
          onPress={handleViewOrders}
          accessibilityLabel={`${pendingOrdersCount} pending orders`}
        >
          <Text style={styles.statIcon}>⏳</Text>
          <Text style={styles.statValue}>{pendingOrdersCount}</Text>
          <Text style={styles.statLabel}>{selectedLanguage === 'ta' ? 'நிலுவை ஆர்டர்கள்' : selectedLanguage === 'hi' ? 'लंबित ऑर्डर' : 'Pending Orders'}</Text>
        </TouchableOpacity>

        {/* 6. Total Products */}
        <TouchableOpacity
          style={styles.statCard}
          onPress={handleViewProducts}
          accessibilityLabel={`${totalProductsCount} total crafts`}
        >
          <Text style={styles.statIcon}>🏷️</Text>
          <Text style={styles.statValue}>{totalProductsCount}</Text>
          <Text style={styles.statLabel}>{selectedLanguage === 'ta' ? 'மொத்த தயாரிப்புகள்' : selectedLanguage === 'hi' ? 'कुल उत्पाद' : 'Total Products'}</Text>
        </TouchableOpacity>
      </View>

      {/* Cluster B2B Opportunities & RFQs Banner */}
      <TouchableOpacity
        style={styles.opportunitiesBanner}
        onPress={() => router.push('/(artisan)/opportunities' as any)}
        activeOpacity={0.8}
        accessibilityLabel="View cluster B2B opportunities and buyer RFQs"
      >
        <View style={{ flex: 1 }}>
          <View style={styles.oppBadge}>
            <Text style={styles.oppBadgeText}>🔥 LIVE CLUSTER RFQS</Text>
          </View>
          <Text style={styles.oppTitle}>
            {selectedLanguage === 'ta'
              ? 'கிளஸ்டர் B2B தேவைகள் & மேற்கோள்கள்'
              : selectedLanguage === 'hi'
              ? 'क्लस्टर थोक मांग एवं कोटेशन'
              : 'Cluster B2B Opportunities & RFQs'}
          </Text>
          <Text style={styles.oppDesc}>
            {selectedLanguage === 'ta'
              ? 'வாங்குபவர்கள் உங்கள் கைவினை கிளஸ்டருக்கு அனுப்பிய தேவைகளைப் பார்த்து மேற்கோள் சமர்ப்பிக்கவும்.'
              : selectedLanguage === 'hi'
              ? 'थोक खरीदारों द्वारा भेजी गई मांग देखें और अपना कोटेशन सबमिट करें।'
              : 'Review wholesale inquiries from verified buyers and submit quotes.'}
          </Text>
        </View>
        <Text style={styles.oppArrow}>→</Text>
      </TouchableOpacity>

      {/* Ask Artifex Multilingual Voice Assistant Banner */}
      <TouchableOpacity
        style={[styles.opportunitiesBanner, { backgroundColor: '#F0F9F4', borderColor: '#34A853', marginTop: 10 }]}
        onPress={() => router.push('/(artisan)/ask-artifex' as any)}
        activeOpacity={0.8}
        accessibilityLabel="Open Ask Artifex voice assistant"
      >
        <View style={{ flex: 1 }}>
          <View style={[styles.oppBadge, { backgroundColor: '#E6F4EA' }]}>
            <Text style={[styles.oppBadgeText, { color: '#137333' }]}>🎙️ AI VOICE ASSISTANT</Text>
          </View>
          <Text style={styles.oppTitle}>
            {selectedLanguage === 'ta'
              ? 'ஆர்ட்டிஃபெக்ஸ் AI உதவியாளரிடம் கேளுங்கள்'
              : selectedLanguage === 'hi'
              ? 'आर्टिफ़ेक्स ध्वनि सहायक से पूछें'
              : 'Ask Artifex Voice Assistant'}
          </Text>
          <Text style={styles.oppDesc}>
            {selectedLanguage === 'ta'
              ? 'உங்கள் சரக்கு, நிலுவை ஆர்டர்கள் மற்றும் வருமானம் குறித்து தமிழில் பேசி உடனுக்குடன் பதில்களைப் பெறுங்கள்.'
              : selectedLanguage === 'hi'
              ? 'अपनी इन्वेंट्री, लंबित ऑर्डर और कुल कमाई के बारे में हिंदी में पूछें और तुरंत जवाब पाएं।'
              : 'Inquire about your inventory, pending orders, and revenue via native voice readout.'}
          </Text>
        </View>
        <Text style={[styles.oppArrow, { color: '#137333' }]}>🎙️ →</Text>
      </TouchableOpacity>

      {/* Sales Performance Chart & Lifecycle Overview */}
      <View style={styles.performanceCard}>
        <View style={styles.performanceHeader}>
          <Text style={styles.performanceTitle}>
            📈 {selectedLanguage === 'ta' ? 'விற்பனை & ஆர்டர் நிலை சுருக்கம்' : selectedLanguage === 'hi' ? 'बिक्री और ऑर्डर स्थिति सारांश' : 'Sales & Order Lifecycle Summary'}
          </Text>
        </View>

        {/* Visual Lifecycle Progress Bar */}
        <View style={styles.lifecycleBarContainer}>
          <View
            style={[
              styles.barSegment,
              { flex: Math.max(orderStatusCounts.delivered, 0.5), backgroundColor: COLORS.deepGreen },
            ]}
          />
          <View
            style={[
              styles.barSegment,
              { flex: Math.max(orderStatusCounts.shipped + orderStatusCounts.ready_to_ship, 0.5), backgroundColor: '#4A90E2' },
            ]}
          />
          <View
            style={[
              styles.barSegment,
              { flex: Math.max(orderStatusCounts.in_production, 0.5), backgroundColor: COLORS.terracotta },
            ]}
          />
          <View
            style={[
              styles.barSegment,
              { flex: Math.max(orderStatusCounts.confirmed, 0.5), backgroundColor: '#F5A623' },
            ]}
          />
          <View
            style={[
              styles.barSegment,
              { flex: Math.max(orderStatusCounts.enquiry + orderStatusCounts.negotiation, 0.5), backgroundColor: '#B8C2CC' },
            ]}
          />
        </View>

        {/* Status Pills Breakdown */}
        <View style={styles.statusPillsRow}>
          <View style={styles.statusPillItem}>
            <View style={[styles.statusDot, { backgroundColor: COLORS.deepGreen }]} />
            <Text style={styles.statusPillLabel}>
              {selectedLanguage === 'ta' ? 'விநியோகம்' : selectedLanguage === 'hi' ? 'वितरित' : 'Delivered'}:{' '}
              <Text style={styles.statusPillBold}>{orderStatusCounts.delivered}</Text>
            </Text>
          </View>
          <View style={styles.statusPillItem}>
            <View style={[styles.statusDot, { backgroundColor: COLORS.terracotta }]} />
            <Text style={styles.statusPillLabel}>
              {selectedLanguage === 'ta' ? 'உற்பத்தி' : selectedLanguage === 'hi' ? 'निर्माण' : 'In Prod'}:{' '}
              <Text style={styles.statusPillBold}>{orderStatusCounts.in_production}</Text>
            </Text>
          </View>
          <View style={styles.statusPillItem}>
            <View style={[styles.statusDot, { backgroundColor: '#F5A623' }]} />
            <Text style={styles.statusPillLabel}>
              {selectedLanguage === 'ta' ? 'உறுதியானது' : selectedLanguage === 'hi' ? 'पुष्टीकृत' : 'Confirmed'}:{' '}
              <Text style={styles.statusPillBold}>{orderStatusCounts.confirmed}</Text>
            </Text>
          </View>
          <View style={styles.statusPillItem}>
            <View style={[styles.statusDot, { backgroundColor: '#B8C2CC' }]} />
            <Text style={styles.statusPillLabel}>
              {selectedLanguage === 'ta' ? 'விசாரணை' : selectedLanguage === 'hi' ? 'पूछताछ' : 'Pending'}:{' '}
              <Text style={styles.statusPillBold}>{orderStatusCounts.enquiry + orderStatusCounts.negotiation}</Text>
            </Text>
          </View>
        </View>
      </View>

      {/* Recent Orders Section */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>
          📦 {selectedLanguage === 'ta' ? 'சமீபத்திய ஆர்டர்கள்' : selectedLanguage === 'hi' ? 'हाल के ऑर्डर' : 'Recent Orders'}
        </Text>
        <TouchableOpacity onPress={handleViewOrders} accessibilityLabel="See more orders">
          <Text style={styles.seeAllLink}>
            {selectedLanguage === 'ta' ? 'மேலும் பார்க்க →' : selectedLanguage === 'hi' ? 'और देखें →' : 'See More →'}
          </Text>
        </TouchableOpacity>
      </View>

      {recentOrders.length > 0 ? (
        recentOrders.map((order) => (
          <TouchableOpacity
            key={order.id}
            style={styles.orderCard}
            onPress={handleViewOrders}
            accessibilityLabel={`Order ${order.orderNumber}`}
          >
            <View style={styles.orderIconBox}>
              <Text style={styles.orderIcon}>📦</Text>
            </View>
            <View style={styles.orderInfoCol}>
              <View style={styles.orderTitleRow}>
                <Text style={styles.orderTitle} numberOfLines={1}>{order.orderNumber}</Text>
                <Text style={styles.orderAmount}>{formatCurrency(order.amount, selectedLanguage)}</Text>
              </View>
              <Text style={styles.orderBuyer}>{order.buyerName}</Text>
              <View style={styles.orderStageRow}>
                <View style={styles.stageBadge}>
                  <Text style={styles.stageText}>🏷️ {order.statusLabel}</Text>
                </View>
                <Text style={styles.dueDateText}>📅 {order.expectedDelivery}</Text>
              </View>
            </View>
          </TouchableOpacity>
        ))
      ) : (
        <View style={styles.emptyOrderBox}>
          <Text style={styles.emptyOrderIcon}>📦</Text>
          <Text style={styles.emptyOrderTitle}>
            {selectedLanguage === 'ta' ? 'தற்போது புதிய ஆர்டர்கள் இல்லை' : selectedLanguage === 'hi' ? 'कोई नया ऑर्डर नहीं है' : 'No recent orders yet'}
          </Text>
          <Text style={styles.emptyOrderSub}>
            {selectedLanguage === 'ta' ? 'வாங்குபவர்களிடமிருந்து ஆர்டர்கள் உறுதிசெய்யப்படும் போது இங்கே தோன்றும்.' : selectedLanguage === 'hi' ? 'खरीदारों द्वारा दिए गए नए ऑर्डर यहाँ दिखाई देंगे।' : 'Confirmed wholesale buyer orders will appear here for fulfilment.'}
          </Text>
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
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  welcomeTextCol: {
    flex: 1,
  },
  welcomeGreeting: {
    fontSize: 13,
    color: COLORS.terracotta,
    fontWeight: '700',
  },
  artisanName: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginVertical: 2,
  },
  clusterTag: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '600',
  },
  profileLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracotta,
    marginTop: 4,
  },
  topBarActions: {
    alignItems: 'flex-end',
    gap: 8,
  },
  quickSignOutBtn: {
    backgroundColor: '#FFEAEA',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#FFC7C7',
  },
  quickSignOutText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#D9534F',
  },
  guestBanner: {
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#FFE082',
    borderRadius: RADIUS.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: SPACING.md,
    alignItems: 'center',
  },
  guestBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8D6E63',
  },
  studioHeroCard: {
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 2,
    borderColor: COLORS.terracottaLight,
    marginBottom: SPACING.lg,
  },
  studioHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  aiBadge: {
    backgroundColor: COLORS.aiTealSurface,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  aiBadgeText: {
    color: COLORS.aiTealDark,
    fontSize: 12,
    fontWeight: '800',
  },
  speedBadge: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  studioTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.terracottaDark,
    marginTop: SPACING.xs,
  },
  studioDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  studioBtnWrapper: {
    marginTop: SPACING.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  seeAllLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  statCardSales: {
    borderColor: COLORS.deepGreen,
    backgroundColor: '#F4F9F4',
  },
  statCardAccent: {
    borderColor: COLORS.terracotta,
    backgroundColor: COLORS.creamSurface,
  },
  statIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  statValueSales: {
    color: COLORS.deepGreen,
  },
  statValueAccent: {
    color: COLORS.terracotta,
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'center',
  },
  performanceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginVertical: SPACING.sm,
  },
  performanceHeader: {
    marginBottom: SPACING.sm,
  },
  performanceTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  lifecycleBarContainer: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: '#ECECEC',
    marginVertical: 8,
  },
  barSegment: {
    height: '100%',
  },
  statusPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  statusPillItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusPillLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  statusPillBold: {
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  orderCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  orderIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  orderIcon: {
    fontSize: 20,
  },
  orderInfoCol: {
    flex: 1,
  },
  orderTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  orderTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryDark,
    flex: 1,
  },
  orderAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.deepGreen,
    marginLeft: 6,
  },
  orderBuyer: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  orderStageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stageBadge: {
    backgroundColor: COLORS.creamSurface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.terracottaLight,
  },
  stageText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  dueDateText: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  emptyOrderBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginVertical: SPACING.xs,
  },
  emptyOrderIcon: {
    fontSize: 32,
    marginBottom: 6,
  },
  emptyOrderTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 4,
    textAlign: 'center',
  },
  emptyOrderSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  recentProductsScroll: {
    marginVertical: SPACING.xs,
  },
  recentProductCard: {
    width: 130,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginRight: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  recentProductImg: {
    width: '100%',
    height: 100,
    borderRadius: RADIUS.sm,
    marginBottom: 6,
  },
  recentProductImgFallback: {
    width: '100%',
    height: 100,
    borderRadius: RADIUS.sm,
    backgroundColor: '#FAF6F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  recentProductTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
    marginBottom: 2,
  },
  recentProductPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  opportunitiesBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1.5,
    borderColor: COLORS.terracotta,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginVertical: SPACING.md,
  },
  oppBadge: {
    backgroundColor: COLORS.terracotta,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    marginBottom: 4,
  },
  oppBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFF',
  },
  oppTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 2,
  },
  oppDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  oppArrow: {
    fontSize: 24,
    color: COLORS.terracotta,
    fontWeight: '800',
    marginLeft: SPACING.sm,
  },
});
