import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Image } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { StatusTimeline, buildDefaultOrderSteps } from '@/components/StatusTimeline';
import { Button } from '@/components/Button';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Toast } from '@/components/Toast';
import { supabase } from '@/services/supabase';
import { subscribeToBuyerOrders } from '@/services/realtimeLifecycle';
import { offerService, ProductOffer } from '@/services/offerService';
import { resolveProductImages } from '@/services/storageImageResolver';

interface OrderItemDetail {
  id: string;
  title: string;
  quantity: number;
  unitPrice: number;
}

interface BuyerOrder {
  id: string;
  orderNumber: string;
  artisanId?: string;
  itemTitle: string;
  artisanName: string;
  items?: OrderItemDetail[];
  quantity: number;
  totalAmount: number;
  status: 'enquiry' | 'confirmed' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered';
  escrowDeposit: number;
  deliveryDate: string;
  trackingNo?: string;
  carrier?: string;
  stageTimestamps?: Record<string, string>;
  imageUrl?: string;
  craftType?: string;
  createdAt?: string;
}

export default function BuyerOrdersScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const user = useAuthStore((state) => state.user);
  const isGuest = useAuthStore((state) => state.isGuest);

  const params = useLocalSearchParams<{ orderId?: string }>();

  const demoOrder: BuyerOrder = {
    id: 'demo-ord-buyer',
    orderNumber: '#ORD-8421',
    itemTitle:
      selectedLanguage === 'ta'
        ? 'அலங்கார டெரகோட்டா கலச தொகுப்பு'
        : selectedLanguage === 'hi'
          ? 'टेराकोटा सजावटी कलश सेट'
          : 'Decorative Terracotta Kalash Set',
    artisanName:
      selectedLanguage === 'ta'
        ? 'கமலி தேவி • கோரக்பூர் GI கிளஸ்டர்'
        : selectedLanguage === 'hi'
          ? 'कमाली देवी • गोरखपुर GI क्लस्टर'
          : 'Kamali Devi • Gorakhpur GI Cluster',
    quantity: 10,
    totalAmount: 18500,
    status: 'shipped',
    carrier: 'India Post (Speed Post)',
    trackingNo: 'IN9876543210',
    escrowDeposit: 18500,
    deliveryDate: '28 Nov 2026',
    craftType: 'Terracotta Pottery',
    createdAt: '20 Nov 2026',
    stageTimestamps: {
      enquiry: '20 Nov',
      confirmed: '21 Nov',
      in_production: '22 Nov',
      ready_to_ship: '24 Nov',
      shipped: '24 Nov',
    },
  };

  const demoOffer: ProductOffer = {
    id: 'demo-offer-1',
    product_id: 'prod-demo-1',
    product_title:
      selectedLanguage === 'ta'
        ? 'அலங்கார டெரகோட்டா கலச தொகுப்பு'
        : selectedLanguage === 'hi'
          ? 'टेराकोटा सजावटी कलश सेट'
          : 'Decorative Terracotta Kalash Set',
    buyer_id: 'guest-buyer',
    artisan_id: 'artisan-demo',
    artisan_name: 'Kamali Devi • Gorakhpur',
    original_price: 1850,
    offered_price: 1550,
    quantity: 5,
    counter_price: null,
    counter_note: null,
    buyer_note: 'Looking for 5 sets for corporate gifting event',
    status: 'accepted',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const [activeTab, setActiveTab] = useState<'orders' | 'offers'>('orders');
  const [orders, setOrders] = useState<BuyerOrder[]>(isGuest ? [demoOrder] : []);
  const [buyerOffers, setBuyerOffers] = useState<ProductOffer[]>(isGuest ? [demoOffer] : []);
  const [selectedOrderId, setSelectedOrderId] = useState<string>(params.orderId || (isGuest ? demoOrder.id : ''));
  const [viewingDetail, setViewingDetail] = useState<boolean>(Boolean(params.orderId));
  const [loading, setLoading] = useState<boolean>(!isGuest);
  const [loadingOffers, setLoadingOffers] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (params.orderId) {
      setSelectedOrderId(params.orderId);
      setViewingDetail(true);
    }
  }, [params.orderId]);

  const fetchOffers = async () => {
    if (isGuest) {
      setBuyerOffers([demoOffer]);
      return;
    }
    if (!user?.id) return;
    setLoadingOffers(true);
    try {
      const data = await offerService.fetchBuyerOffers(user.id);
      setBuyerOffers(data);
    } catch {
      // Ignored
    } finally {
      setLoadingOffers(false);
    }
  };

  useEffect(() => {
    fetchOffers();
  }, [user?.id, isGuest]);

  useEffect(() => {
    if (isGuest) {
      setOrders([demoOrder]);
      setSelectedOrderId(params.orderId || demoOrder.id);
      setLoading(false);
      return;
    }

    const userId = user?.id;
    if (!userId) {
      setOrders([]);
      setLoading(false);
      return;
    }

    let isMounted = true;
    async function fetchBuyerOrders() {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('orders')
          .select(`
            id,
            status,
            artisan_id,
            subtotal,
            shipping,
            total,
            tracking_no,
            carrier,
            created_at,
            expected_delivery,
            artisan:profiles!orders_artisan_id_fkey(id, full_name, state, district),
            order_items(
              id,
              qty,
              unit_price,
              product:products(
                id,
                title,
                category:categories(name, slug),
                product_images(id, thumb_path, enhanced_path, original_path, is_primary)
              )
            ),
            order_events(status, created_at, note)
          `)
          .eq('buyer_id', userId)
          .order('created_at', { ascending: false });

        if (!isMounted) return;

        if (error) {
          console.warn('Buyer orders fetch error:', error.message);
          setOrders([]);
        } else if (data && data.length > 0) {
          const mapped: BuyerOrder[] = data.map((row: any) => {
            const rawItems = row.order_items || [];
            const mappedItems: OrderItemDetail[] = rawItems.map((it: any) => {
              const pTitle = it.product?.title;
              const title =
                typeof pTitle === 'object' && pTitle !== null
                  ? pTitle[selectedLanguage] || pTitle.en || Object.values(pTitle)[0] || 'Handcrafted Craft'
                  : pTitle || 'Handcrafted Craft';
              return {
                id: it.id,
                title,
                quantity: it.qty || 1,
                unitPrice: Number(it.unit_price) || 0,
              };
            });

            const firstProd = rawItems[0]?.product;
            const prodImages = Array.isArray(firstProd?.product_images) ? firstProd.product_images : [];
            const primaryImg = prodImages.find((img: any) => img.is_primary) || prodImages[0] || null;
            const resolvedImg = resolveProductImages(primaryImg);
            const imageUrl = resolvedImg.primaryDisplayUrl || resolvedImg.thumbnailUrl || resolvedImg.originalUrl;
            const catObj = Array.isArray(firstProd?.category) ? firstProd.category[0] : firstProd?.category;
            const craftType = typeof catObj?.name === 'object' ? catObj?.name?.en : catObj?.name || 'Handicrafts';
            const createdAtDate = row.created_at
              ? new Date(row.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
              : '';

            const firstTitle = mappedItems[0]?.title || 'Handcrafted Artisan Craft';
            const itemTitle =
              mappedItems.length > 1
                ? `${firstTitle} +${mappedItems.length - 1} more`
                : firstTitle;
            const totalQty = rawItems.reduce((acc: number, it: any) => acc + (it.qty || 1), 0);
            const artObj = Array.isArray(row.artisan) ? row.artisan[0] : row.artisan;
            const artisanName = artObj?.full_name ? `${artObj.full_name} • ${artObj.district || artObj.state || 'GI Guild'}` : 'Heritage Artisan Master';

            let mappedStatus: BuyerOrder['status'] = 'in_production';
            if (row.status === 'enquiry') mappedStatus = 'enquiry';
            else if (row.status === 'confirmed') mappedStatus = 'confirmed';
            else if (row.status === 'production') mappedStatus = 'in_production';
            else if (row.status === 'ready_to_ship') mappedStatus = 'ready_to_ship';
            else if (row.status === 'shipped') mappedStatus = 'shipped';
            else if (row.status === 'delivered') mappedStatus = 'delivered';

            // Extract stage timestamps
            const stageTimestamps: Record<string, string> = {};
            if (row.created_at) {
              stageTimestamps.enquiry = new Date(row.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
            }
            if (row.order_events && Array.isArray(row.order_events)) {
              for (const ev of row.order_events) {
                if (ev.status && ev.created_at) {
                  stageTimestamps[ev.status] = new Date(ev.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
                }
              }
            }

            return {
              id: row.id,
              orderNumber: `#ORD-${row.id.substring(0, 6).toUpperCase()}`,
              artisanId: row.artisan_id,
              itemTitle,
              artisanName,
              items: mappedItems,
              quantity: totalQty || 1,
              totalAmount: Number(row.total) || 0,
              status: mappedStatus,
              escrowDeposit: Number(row.total) || 0,
              deliveryDate: row.expected_delivery || 'Standard Delivery',
              trackingNo: row.tracking_no,
              carrier: row.carrier,
              stageTimestamps,
              imageUrl,
              craftType,
              createdAt: createdAtDate,
            };
          });

          setOrders(mapped);
          if (params.orderId) {
            setSelectedOrderId(params.orderId);
            setViewingDetail(true);
          } else {
            setSelectedOrderId(mapped[0]?.id || '');
          }
        } else {
          setOrders([]);
        }
      } catch (err) {
        console.warn('Unexpected error in buyer orders:', err);
        setOrders([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchBuyerOrders();

    // Supabase Realtime Subscription for Buyer Orders (stable channel: orders:buyer:USER_ID)
    const sub = subscribeToBuyerOrders(
      userId,
      () => {
        if (isMounted) fetchBuyerOrders();
      },
      (err) => {
        console.warn('[buyer/orders] Realtime subscription error:', err?.message || err);
      }
    );

    return () => {
      isMounted = false;
      sub.unsubscribe();
    };
  }, [user?.id, isGuest]);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || orders[0];

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'வாங்குபவர் ஆர்டர்கள் கண்காணிப்பு. உங்கள் தொகை எஸ்க்ரோவில் பாதுகாப்பாக உள்ளது. பொருட்கள் அனுப்பப்பட்டதும் சரிபார்த்து தொகையை விடுவிக்கலாம்.'
      : selectedLanguage === 'hi'
        ? 'खरीद ऑर्डर ट्रैकिंग। आपका पूरा भुगतान सुरक्षित एस्क्रो में सुरक्षित है। शिल्प प्राप्त होने और गुणवत्ता जांच के बाद ही कारीगर को भुगतान जारी करें।'
        : 'Buyer order tracking. Funds are held in escrow and will be released only after delivery confirmation.';

  const handleOpenChat = (orderOrArtisanId?: BuyerOrder | string) => {
    speechService.triggerHaptic('light');
    if (!orderOrArtisanId) {
      router.push('/(buyer)/messages' as any);
      return;
    }
    if (typeof orderOrArtisanId === 'string') {
      router.push({
        pathname: '/(buyer)/messages' as any,
        params: { artisanId: orderOrArtisanId },
      });
      return;
    }
    const order = orderOrArtisanId;
    if (order.artisanId) {
      router.push({
        pathname: '/(buyer)/messages' as any,
        params: {
          artisanId: order.artisanId,
          artisanName: order.artisanName,
          productId: order.items?.[0]?.id,
          productTitle: order.itemTitle,
        },
      });
    } else {
      router.push('/(buyer)/messages' as any);
    }
  };

  const handleMakeRfqFromOrder = (order: BuyerOrder) => {
    speechService.triggerHaptic('medium');
    router.push({
      pathname: '/(buyer)/rfqs' as any,
      params: {
        createRfq: 'true',
        productId: order.items?.[0]?.id || '',
        title: order.itemTitle,
        description: `Bulk custom order inquiry for ${order.itemTitle} (Reference: ${order.orderNumber})`,
        imageUrl: order.imageUrl || '',
        categoryName: order.craftType || 'Handicrafts',
        cluster: order.artisanName,
        quantity: String(order.quantity * 5 || 50),
        targetPrice: String(Math.round(order.totalAmount / (order.quantity || 1))),
      },
    });
  };

  const handleConfirmReceipt = () => {
    if (!selectedOrder) return;
    if (selectedOrder.status !== 'shipped') {
      Alert.alert(
        selectedLanguage === 'ta' ? 'ஆர்டர் இன்னும் அனுப்பப்படவில்லை' : selectedLanguage === 'hi' ? 'ऑर्डर अभी भेजा नहीं गया है' : 'Order Not Shipped',
        selectedLanguage === 'ta'
          ? 'கைவினைஞர் பொருட்களை அனுப்பி கூரியர் விவரங்களை அளித்த பின்னரே நீங்கள் விநியோகத்தை உறுதிப்படுத்த முடியும்.'
          : selectedLanguage === 'hi'
            ? 'कारीगर द्वारा सामग्री भेजने और ट्रैकिंग दर्ज करने के बाद ही आप डिलीवरी की पुष्टि कर सकते हैं।'
            : 'You can only confirm delivery after the artisan has dispatched the package and provided tracking details.'
      );
      return;
    }

    Alert.alert(
      selectedLanguage === 'ta' ? 'விநியோகத்தை உறுதிப்படுத்து & தொகையை விடுவி' : selectedLanguage === 'hi' ? 'डिलीवरी की पुष्टि करें व भुगतान जारी करें' : 'Confirm Delivery & Release Payment',
      selectedLanguage === 'ta'
        ? `"${selectedOrder.itemTitle}" பொருட்கள் நல்ல நிலையில் கிடைத்தனவா? எஸ்க்ரோ தொகையான ${formatCurrency(selectedOrder.totalAmount, selectedLanguage)} கைவினைஞருக்கு மாற்றப்படும்.`
        : selectedLanguage === 'hi'
          ? `क्या आपको "${selectedOrder.itemTitle}" संतोषजनक स्थिति में प्राप्त हुआ? एस्क्रो से ${formatCurrency(selectedOrder.totalAmount, selectedLanguage)} कारीगर को जारी कर दिया जाएगा।`
          : `Have you received "${selectedOrder.itemTitle}" in good condition? This will release ${formatCurrency(selectedOrder.totalAmount, selectedLanguage)} from escrow directly to the artisan.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: selectedLanguage === 'ta' ? 'ஆம், கிடைத்தது' : selectedLanguage === 'hi' ? 'हाँ, प्राप्त हुआ' : 'Yes, Confirm & Release',
          onPress: async () => {
            speechService.triggerHaptic('success');
            const todayStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

            setOrders((prev) =>
              prev.map((o) =>
                o.id === selectedOrder.id
                  ? {
                    ...o,
                    status: 'delivered',
                    stageTimestamps: { ...(o.stageTimestamps || {}), delivered: todayStr },
                  }
                  : o
              )
            );

            if (!isGuest && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selectedOrder.id)) {
              try {
                const { error: rpcErr } = await supabase.rpc('transition_order_status', {
                  p_order_id: selectedOrder.id,
                  p_new_status: 'delivered',
                  p_actor_id: user?.id,
                  p_note: 'Buyer confirmed receipt and inspection. Escrow released.',
                });

                if (rpcErr) {
                  await supabase
                    .from('orders')
                    .update({ status: 'delivered' })
                    .eq('id', selectedOrder.id);
                }
              } catch (e) {
                console.warn('Error releasing escrow in Supabase:', e);
              }
            }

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
          },
        },
      ]
    );
  };

  const handleProceedOfferCheckout = async (offer: ProductOffer) => {
    speechService.triggerHaptic('success');
    const unitPrice = offer.counter_price || offer.offered_price;
    const subtotal = unitPrice * offer.quantity;
    const shipping = offer.quantity >= 10 ? 0 : 250;
    const total = subtotal + shipping;

    try {
      if (!isGuest && user?.id && offer.artisan_id) {
        const { data: newOrder, error: orderErr } = await supabase
          .from('orders')
          .insert({
            buyer_id: user.id,
            artisan_id: offer.artisan_id,
            status: 'confirmed',
            subtotal,
            shipping,
            total,
            ship_address: {
              address_line: 'Buyer Commercial Hub',
              city: 'New Delhi',
              state: 'Delhi',
              pincode: '110001',
            },
          })
          .select('id')
          .single();

        if (!orderErr && newOrder?.id) {
          await supabase.from('order_items').insert({
            order_id: newOrder.id,
            product_id: offer.product_id,
            qty: offer.quantity,
            unit_price: unitPrice,
          });

          await supabase
            .from('product_offers')
            .update({ status: 'ordered', updated_at: new Date().toISOString() })
            .eq('id', offer.id);
        }
      }

      setBuyerOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, status: 'ordered' } : o))
      );

      const notice =
        selectedLanguage === 'ta'
          ? `ஒப்புக்கொள்ளப்பட்ட விலையான ${formatCurrency(unitPrice, selectedLanguage)} இல் ஆர்டர் வெற்றிகரமாக பதிவு செய்யப்பட்டது!`
          : selectedLanguage === 'hi'
            ? `सहमति मूल्य ${formatCurrency(unitPrice, selectedLanguage)} पर ऑर्डर सफलतापूर्वक दर्ज हो गया!`
            : `Order confirmed successfully at agreed negotiated price of ${formatCurrency(unitPrice, selectedLanguage)}!`;

      Alert.alert(
        selectedLanguage === 'ta' ? 'ஆர்டர் உறுதிசெய்யப்பட்டது 🎉' : selectedLanguage === 'hi' ? 'ऑर्डर पुष्ट हुआ 🎉' : 'Order Placed at Agreed Price 🎉',
        notice
      );
      speechService.speak(notice, selectedLanguage);
      setActiveTab('orders');
    } catch (e: any) {
      Alert.alert('Checkout Note', e?.message || 'Could not complete checkout. Please try again.');
    }
  };

  const handleRespondToCounter = async (offerId: string, action: 'accept' | 'reject') => {
    speechService.triggerHaptic(action === 'accept' ? 'success' : 'light');
    try {
      await offerService.buyerRespondToCounter(offerId, action);
      setBuyerOffers((prev) =>
        prev.map((o) => {
          if (o.id === offerId) {
            return {
              ...o,
              status: action === 'accept' ? 'accepted' : 'rejected',
              offered_price: action === 'accept' && o.counter_price ? o.counter_price : o.offered_price,
            };
          }
          return o;
        })
      );
      const msg = action === 'accept' ? 'Counter-offer accepted! You can now proceed to checkout.' : 'Counter-offer declined.';
      setToastMessage(msg);
      speechService.speak(msg, selectedLanguage);
    } catch {
      Alert.alert('Note', 'Could not update counter response.');
    }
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

      {/* Guest Mode Indicator */}
      {isGuest && (
        <View style={styles.guestBanner}>
          <Text style={styles.guestBannerText}>
            🌟 {selectedLanguage === 'ta' ? 'டெமோ வாங்குபவர் பார்வை' : selectedLanguage === 'hi' ? 'अतिथि खरीदार दृश्य' : 'Guest Buyer Demo Mode'}
          </Text>
        </View>
      )}

      {/* Segmented Tab: Orders vs Price Offers */}
      <View style={styles.segmentTabBar}>
        <TouchableOpacity
          style={[styles.segmentTab, activeTab === 'orders' && styles.segmentTabActive]}
          onPress={() => {
            speechService.triggerHaptic('light');
            setActiveTab('orders');
          }}
        >
          <Text style={[styles.segmentTabText, activeTab === 'orders' && styles.segmentTabTextActive]}>
            📦 {selectedLanguage === 'ta' ? `ஆர்டர்கள் (${orders.length})` : selectedLanguage === 'hi' ? `ऑर्डर (${orders.length})` : `My Orders (${orders.length})`}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.segmentTab, activeTab === 'offers' && styles.segmentTabActive]}
          onPress={() => {
            speechService.triggerHaptic('light');
            setActiveTab('offers');
            fetchOffers();
          }}
        >
          <Text style={[styles.segmentTabText, activeTab === 'offers' && styles.segmentTabTextActive]}>
            🤝 {selectedLanguage === 'ta' ? `விலை பேரம் (${buyerOffers.length})` : selectedLanguage === 'hi' ? `मूलभाव प्रस्ताव (${buyerOffers.length})` : `Price Offers (${buyerOffers.length})`}
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'offers' ? (
        loadingOffers ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.deepGreen} />
          </View>
        ) : buyerOffers.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>🤝</Text>
            <Text style={styles.emptyTitle}>
              {selectedLanguage === 'ta' ? 'விலை சலுகைகள் எதுவும் இல்லை' : selectedLanguage === 'hi' ? 'कोई सक्रिय प्रस्ताव नहीं' : 'No price offers yet'}
            </Text>
            <Text style={styles.emptySub}>
              {selectedLanguage === 'ta'
                ? 'கைவினைஞர் பொருட்களுக்கு விலை பேரம் பேச "Make an Offer" பொத்தானைப் பயன்படுத்தவும்.'
                : selectedLanguage === 'hi'
                  ? 'शिल्प सामग्री पर मोलभाव करने हेतु उत्पाद पेज पर "Make an Offer" दबाएं।'
                  : 'Tap "Make an Offer" on any product card or details view to propose your customized wholesale price.'}
            </Text>
          </View>
        ) : (
          <View style={styles.offersContainer}>
            {buyerOffers.map((offer) => {
              const isAccepted = offer.status === 'accepted';
              const isCountered = offer.status === 'countered';
              const isRejected = offer.status === 'rejected';
              const isOrdered = offer.status === 'ordered';
              const isPending = offer.status === 'pending';

              const agreedPrice = offer.counter_price || offer.offered_price;

              return (
                <View key={offer.id} style={styles.offerCard}>
                  <View style={styles.offerHeaderRow}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.offerTitle}>{offer.product_title || 'Handcrafted Craft Piece'}</Text>
                      <Text style={styles.offerArtisanSub}>
                        {selectedLanguage === 'ta' ? 'கைவினைஞர்: ' : selectedLanguage === 'hi' ? 'शिल्पकार: ' : 'Artisan: '}
                        {offer.artisan_name || 'Master Artisan'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.offerStatusBadge,
                        isAccepted && styles.badgeAccepted,
                        isCountered && styles.badgeCountered,
                        isOrdered && styles.badgeOrdered,
                        isRejected && styles.badgeRejected,
                        isPending && styles.badgePending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.offerStatusText,
                          isAccepted && styles.badgeTextAccepted,
                          isCountered && styles.badgeTextCountered,
                          isOrdered && styles.badgeTextOrdered,
                          isRejected && styles.badgeTextRejected,
                          isPending && styles.badgeTextPending,
                        ]}
                      >
                        {isAccepted
                          ? '✓ Accepted'
                          : isCountered
                            ? '🔄 Counter-Offer'
                            : isOrdered
                              ? '🛍️ Ordered'
                              : isRejected
                                ? '✕ Declined'
                                : '⏳ Pending'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.offerPricingGrid}>
                    <View style={styles.offerPriceCol}>
                      <Text style={styles.offerPriceColLabel}>Listed</Text>
                      <Text style={styles.offerPriceColOriginal}>{formatCurrency(offer.original_price, selectedLanguage)}</Text>
                    </View>
                    <View style={styles.offerPriceCol}>
                      <Text style={styles.offerPriceColLabel}>Your Offer</Text>
                      <Text style={styles.offerPriceColOffered}>{formatCurrency(offer.offered_price, selectedLanguage)}</Text>
                    </View>
                    <View style={styles.offerPriceCol}>
                      <Text style={styles.offerPriceColLabel}>Qty</Text>
                      <Text style={styles.offerPriceColVal}>{offer.quantity} units</Text>
                    </View>
                    <View style={styles.offerPriceCol}>
                      <Text style={styles.offerPriceColLabel}>Total Value</Text>
                      <Text style={styles.offerPriceColVal}>{formatCurrency(agreedPrice * offer.quantity, selectedLanguage)}</Text>
                    </View>
                  </View>

                  {offer.buyer_note ? (
                    <View style={styles.offerNoteBox}>
                      <Text style={styles.offerNoteText}>📝 "{offer.buyer_note}"</Text>
                    </View>
                  ) : null}

                  {isCountered && (
                    <View style={styles.counterAlertBox}>
                      <Text style={styles.counterAlertTitle}>
                        💬 Artisan Counter-Price: {formatCurrency(offer.counter_price || 0, selectedLanguage)} / unit
                      </Text>
                      {offer.counter_note ? (
                        <Text style={styles.counterAlertNote}>"{offer.counter_note}"</Text>
                      ) : null}
                      <View style={styles.counterActionsRow}>
                        <TouchableOpacity
                          style={styles.counterAcceptBtn}
                          onPress={() => handleRespondToCounter(offer.id, 'accept')}
                        >
                          <Text style={styles.counterAcceptBtnText}>
                            ✓ Accept Counter ({formatCurrency(offer.counter_price || 0, selectedLanguage)})
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.counterDeclineBtn}
                          onPress={() => handleRespondToCounter(offer.id, 'reject')}
                        >
                          <Text style={styles.counterDeclineBtnText}>✕ Decline</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {isAccepted && (
                    <TouchableOpacity
                      style={styles.proceedCheckoutBtn}
                      onPress={() => handleProceedOfferCheckout(offer)}
                    >
                      <Text style={styles.proceedCheckoutBtnText}>
                        ⚡ Proceed to Checkout at Agreed {formatCurrency(agreedPrice, selectedLanguage)}/unit →
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
        )
      ) : loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={COLORS.deepGreen} />
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyIcon}>🛍️</Text>
          <Text style={styles.emptyTitle}>
            {selectedLanguage === 'ta' ? 'ஆர்டர்கள் எதுவும் வைக்கப்படவில்லை' : selectedLanguage === 'hi' ? 'अभी तक कोई ऑर्डर नहीं दिया गया' : 'No orders placed yet'}
          </Text>
          <Text style={styles.emptySub}>
            {selectedLanguage === 'ta'
              ? 'கைவினைஞர் சந்தையிலிருந்து உண்மையான GI கைவினைகளைத் தேர்வுசெய்து உங்கள் முதல் ஆர்டரை வைக்கவும்.'
              : selectedLanguage === 'hi'
                ? 'कारीगर बाज़ार से प्रामाणिक जीआई शिल्प चुनें और अपना पहला ऑर्डर दें।'
                : 'Browse certified GI crafts in the Artisan Marketplace to place your first wholesale order.'}
          </Text>
        </View>
      ) : !viewingDetail ? (
        <View style={styles.orderListContainer}>
          <Text style={styles.listSubheading}>
            {selectedLanguage === 'ta'
              ? `பதிவு செய்யப்பட்ட ஆர்டர்கள் (${orders.length})`
              : selectedLanguage === 'hi'
                ? `सभी दर्ज खरीद आदेश (${orders.length})`
                : `All Placed Purchase Orders (${orders.length})`}
          </Text>

          {orders.map((ord) => {
            const isDelivered = ord.status === 'delivered';
            const isShipped = ord.status === 'shipped';
            const isProduction = ord.status === 'in_production';
            const isReadyToShip = ord.status === 'ready_to_ship';
            const isConfirmed = ord.status === 'confirmed';
            const isEnquiry = ord.status === 'enquiry';

            return (
              <TouchableOpacity
                key={ord.id}
                style={styles.orderListItemCard}
                onPress={() => {
                  speechService.triggerHaptic('light');
                  setSelectedOrderId(ord.id);
                  setViewingDetail(true);
                }}
                activeOpacity={0.85}
              >
                <View style={styles.orderListCardHeader}>
                  <View>
                    <Text style={styles.orderNum}>{ord.orderNumber}</Text>
                    {ord.createdAt ? <Text style={styles.orderDateText}>{ord.createdAt}</Text> : null}
                  </View>
                  <View
                    style={[
                      styles.orderStatusBadge,
                      isDelivered && styles.badgeDelivered,
                      isShipped && styles.badgeShipped,
                      isProduction && styles.badgeProduction,
                      isReadyToShip && styles.badgeReadyToShip,
                      isConfirmed && styles.badgeConfirmed,
                      isEnquiry && styles.badgeEnquiry,
                    ]}
                  >
                    <Text style={styles.orderStatusBadgeText}>
                      {isDelivered
                        ? '✅ Delivered'
                        : isShipped
                          ? '🚚 In Transit'
                          : isReadyToShip
                            ? '📦 Packed'
                            : isProduction
                              ? '🔨 In Production'
                              : isConfirmed
                                ? '📝 Confirmed'
                                : '⏳ Enquiry'}
                    </Text>
                  </View>
                </View>

                <View style={styles.orderListCardBody}>
                  {ord.imageUrl ? (
                    <Image source={{ uri: ord.imageUrl }} style={styles.orderProductThumb} resizeMode="cover" />
                  ) : (
                    <View style={styles.orderProductThumbPlaceholder}>
                      <Text style={{ fontSize: 24 }}>🏺</Text>
                    </View>
                  )}
                  <View style={styles.orderProductInfo}>
                    <Text style={styles.orderProductTitle} numberOfLines={2}>
                      {ord.itemTitle}
                    </Text>
                    <Text style={styles.orderProductArtisan} numberOfLines={1}>
                      {ord.artisanName}
                    </Text>
                    <View style={styles.orderProductMetaRow}>
                      <Text style={styles.orderProductQty}>
                        {ord.quantity} {selectedLanguage === 'ta' ? 'அலகுகள்' : selectedLanguage === 'hi' ? 'नग' : 'units'}
                      </Text>
                      <Text style={styles.orderProductPrice}>
                        {formatCurrency(ord.totalAmount, selectedLanguage)}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.orderListCardFooter}>
                  <Text style={styles.escrowMiniBadge}>
                    🛡️ {formatCurrency(ord.escrowDeposit, selectedLanguage)} Escrow Protected
                  </Text>
                  <Text style={styles.viewDetailsPrompt}>
                    {selectedLanguage === 'ta' ? 'விவரங்கள் & நிலை →' : selectedLanguage === 'hi' ? 'विवरण व स्थिति →' : 'View Full Details & Timeline →'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : selectedOrder ? (
        <>
          {/* Back to List Navigation */}
          <TouchableOpacity
            style={styles.backToOrdersBtn}
            onPress={() => {
              speechService.triggerHaptic('light');
              setViewingDetail(false);
            }}
          >
            <Text style={styles.backToOrdersText}>
              ← {selectedLanguage === 'ta' ? 'அனைத்து ஆர்டர்களுக்கும் திரும்பு' : selectedLanguage === 'hi' ? 'सभी ऑर्डरों पर वापस जाएं' : `Back to All Orders (${orders.length})`}
            </Text>
          </TouchableOpacity>

          {/* Main Order Card */}
          <View style={styles.orderCard}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1, marginRight: SPACING.sm }}>
                <Text style={styles.orderNum}>{selectedOrder.orderNumber}</Text>
                <Text style={styles.title}>{selectedOrder.itemTitle}</Text>
              </View>
              <Text style={styles.price}>{formatCurrency(selectedOrder.totalAmount, selectedLanguage)}</Text>
            </View>

            <Text style={styles.artisanSub}>
              {selectedLanguage === 'ta' ? 'கைவினைஞர்: ' : selectedLanguage === 'hi' ? 'कलाकार: ' : 'Artisan: '}
              {selectedOrder.artisanName}
            </Text>

            <View style={styles.escrowBox}>
              <Text style={styles.escrowText}>
                {selectedLanguage === 'ta'
                  ? `🔒 ${formatCurrency(selectedOrder.escrowDeposit, selectedLanguage)} எஸ்க்ரோவில் பாதுகாப்பாக உள்ளது. பொருட்கள் கிடைத்ததும் ஒப்புதல் அளிக்கவும்.`
                  : selectedLanguage === 'hi'
                    ? `🔒 ${formatCurrency(selectedOrder.escrowDeposit, selectedLanguage)} एस्क्रो में लॉक है। माल मिलने पर संतुष्टि की पुष्टि करें।`
                    : `🔒 ${formatCurrency(selectedOrder.escrowDeposit, selectedLanguage)} held securely in escrow until delivery confirmation.`}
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
          <StatusTimeline
            currentStatus={selectedOrder.status}
            steps={buildDefaultOrderSteps(selectedLanguage, selectedOrder.stageTimestamps)}
            languageCode={selectedLanguage}
          />

          {/* Action Sections according to strict sequential stages */}
          {selectedOrder.status === 'enquiry' && (
            <View style={styles.actionSection}>
              <View style={styles.stageStatusCard}>
                <Text style={styles.stageStatusTitle}>
                  ⏳ {selectedLanguage === 'ta' ? 'கைவினைஞர் பரிசீலனையில் உள்ளது' : selectedLanguage === 'hi' ? 'कारीगर स्वीकृति प्रतीक्षारत' : 'Awaiting Artisan Confirmation'}
                </Text>
                <Text style={styles.stageStatusDesc}>
                  {selectedLanguage === 'ta'
                    ? 'உங்கள் கோரிக்கை கைவினைஞருக்கு அனுப்பப்பட்டுள்ளது. கைவினைஞர் உறுதிப்படுத்தியதும் உற்பத்தி தொடங்கும்.'
                    : selectedLanguage === 'hi'
                      ? 'आपका अनुरोध कारीगर को भेजा गया है। कारीगर द्वारा पुष्टि के बाद निर्माण शुरू होगा।'
                      : 'Your wholesale request has been submitted. Production begins once the artisan confirms availability.'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.chatActionBtn}
                onPress={() => handleOpenChat(selectedOrder)}
              >
                <Text style={styles.chatActionBtnText}>
                  {selectedLanguage === 'ta' ? '💬 கைவினைஞருடன் அரட்டையடிக்கவும்' : selectedLanguage === 'hi' ? '💬 कारीगर से चैट करें' : '💬 Chat with Artisan'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rfqOrderBtn}
                onPress={() => handleMakeRfqFromOrder(selectedOrder)}
              >
                <Text style={styles.rfqOrderBtnText}>
                  {selectedLanguage === 'ta' ? '📋 மொத்த RFQ கோரிக்கை விடுக்கவும்' : selectedLanguage === 'hi' ? '📋 इस ऑर्डर का थोक RFQ बनाएं' : '📋 Request Custom Bulk RFQ'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {selectedOrder.status === 'confirmed' && (
            <View style={styles.actionSection}>
              <View style={styles.stageStatusCard}>
                <Text style={styles.stageStatusTitle}>
                  📝 {selectedLanguage === 'ta' ? 'ஆர்டர் உறுதி செய்யப்பட்டது' : selectedLanguage === 'hi' ? 'ऑर्डर स्वीकृत' : 'Order Confirmed - Production Pending'}
                </Text>
                <Text style={styles.stageStatusDesc}>
                  {selectedLanguage === 'ta'
                    ? 'கைவினைஞர் உங்கள் ஆர்டரை ஏற்றுக்கொண்டுள்ளார். விரைவில் உற்பத்தி தொடங்கப்படும்.'
                    : selectedLanguage === 'hi'
                      ? 'कारीगर ने आपका ऑर्डर स्वीकार कर लिया है। शीघ्र ही निर्माण शुरू होगा।'
                      : 'The artisan has accepted your order. Materials and workbench preparations are underway.'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.chatActionBtn}
                onPress={() => handleOpenChat(selectedOrder)}
              >
                <Text style={styles.chatActionBtnText}>
                  {selectedLanguage === 'ta' ? '💬 கைவினைஞருடன் அரட்டையடிக்கவும்' : selectedLanguage === 'hi' ? '💬 कारीगर से चैट करें' : '💬 Chat with Artisan'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rfqOrderBtn}
                onPress={() => handleMakeRfqFromOrder(selectedOrder)}
              >
                <Text style={styles.rfqOrderBtnText}>
                  {selectedLanguage === 'ta' ? '📋 மொத்த RFQ கோரிக்கை விடுக்கவும்' : selectedLanguage === 'hi' ? '📋 इस ऑर्डर का थोक RFQ बनाएं' : '📋 Request Custom Bulk RFQ'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {selectedOrder.status === 'in_production' && (
            <View style={styles.actionSection}>
              <View style={styles.stageStatusCard}>
                <Text style={styles.stageStatusTitle}>
                  🔨 {selectedLanguage === 'ta' ? 'உற்பத்தி நடைபெற்று வருகிறது' : selectedLanguage === 'hi' ? 'शिल्प निर्माण प्रगति पर' : 'Artisan Crafting in Progress'}
                </Text>
                <Text style={styles.stageStatusDesc}>
                  {selectedLanguage === 'ta'
                    ? 'பாரம்பரிய கைவினை நுணுக்கங்களுடன் உங்கள் பொருட்கள் தயாரிக்கப்பட்டு வருகின்றன.'
                    : selectedLanguage === 'hi'
                      ? 'प्रामाणिक पारंपरिक विधियों से आपके शिल्प का निर्माण किया जा रहा है।'
                      : 'Master artisan is handcrafting your order according to GI certification specifications.'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.chatActionBtn}
                onPress={() => handleOpenChat(selectedOrder)}
              >
                <Text style={styles.chatActionBtnText}>
                  {selectedLanguage === 'ta' ? '💬 கைவினைஞருடன் அரட்டையடிக்கவும்' : selectedLanguage === 'hi' ? '💬 कारीगर से चैट करें' : '💬 Chat with Artisan'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rfqOrderBtn}
                onPress={() => handleMakeRfqFromOrder(selectedOrder)}
              >
                <Text style={styles.rfqOrderBtnText}>
                  {selectedLanguage === 'ta' ? '📋 மொத்த RFQ கோரிக்கை விடுக்கவும்' : selectedLanguage === 'hi' ? '📋 इस ऑर्डर का थोक RFQ बनाएं' : '📋 Request Custom Bulk RFQ'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {selectedOrder.status === 'ready_to_ship' && (
            <View style={styles.actionSection}>
              <View style={styles.stageStatusCard}>
                <Text style={styles.stageStatusTitle}>
                  📦 {selectedLanguage === 'ta' ? 'பேக்கிங் முடிந்தது - அனுப்புதல் தயார்' : selectedLanguage === 'hi' ? 'पैकिंग पूर्ण - प्रेषण प्रतीक्षारत' : 'Packed & Awaiting Courier Handover'}
                </Text>
                <Text style={styles.stageStatusDesc}>
                  {selectedLanguage === 'ta'
                    ? 'தர பரிசோதனை முடிந்து பாதுகாப்பாக பேக் செய்யப்பட்டுள்ளது. கூரியர் வசம் ஒப்படைக்கப்படும்.'
                    : selectedLanguage === 'hi'
                      ? 'गुणवत्ता जांच के बाद सुरक्षित पैक हो चुका है। कूरियर को सौंपा जाने वाला है।'
                      : 'Quality inspected and safely packed. Courier pickup has been scheduled.'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.chatActionBtn}
                onPress={() => handleOpenChat(selectedOrder)}
              >
                <Text style={styles.chatActionBtnText}>
                  {selectedLanguage === 'ta' ? '💬 கைவினைஞருடன் அரட்டையடிக்கவும்' : selectedLanguage === 'hi' ? '💬 कारीगर से चैट करें' : '💬 Chat with Artisan'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rfqOrderBtn}
                onPress={() => handleMakeRfqFromOrder(selectedOrder)}
              >
                <Text style={styles.rfqOrderBtnText}>
                  {selectedLanguage === 'ta' ? '📋 மொத்த RFQ கோரிக்கை விடுக்கவும்' : selectedLanguage === 'hi' ? '📋 इस ऑर्डर का थोक RFQ बनाएं' : '📋 Request Custom Bulk RFQ'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {selectedOrder.status === 'shipped' && (
            <View style={styles.actionSection}>
              {/* Shipping Logistics Card */}
              <View style={styles.shippedTrackingCard}>
                <Text style={styles.shippedTrackingTitle}>
                  🚚 {selectedLanguage === 'ta' ? 'பொருட்கள் வழியில் உள்ளன' : selectedLanguage === 'hi' ? 'सामग्री पारगमन में है' : 'Package in Transit'}
                </Text>
                <Text style={styles.shippedTrackingInfo}>
                  {selectedLanguage === 'ta' ? 'கூரியர் சேவை: ' : selectedLanguage === 'hi' ? 'कूरियर: ' : 'Logistics: '}
                  <Text style={{ fontWeight: '800' }}>{selectedOrder.carrier || 'Logistics Partner'}</Text>
                  {'\n'}
                  {selectedLanguage === 'ta' ? 'டிராக்கிங் / ரசீது எண்: ' : selectedLanguage === 'hi' ? 'ट्रैकिंग नंबर: ' : 'Tracking #: '}
                  <Text style={{ fontWeight: '800' }}>{selectedOrder.trackingNo || 'AWB Active'}</Text>
                </Text>
              </View>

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

              <TouchableOpacity
                style={styles.chatActionBtn}
                onPress={() => handleOpenChat(selectedOrder)}
              >
                <Text style={styles.chatActionBtnText}>
                  {selectedLanguage === 'ta' ? '💬 கைவினைஞருடன் அரட்டையடிக்கவும்' : selectedLanguage === 'hi' ? '💬 कारीगर से चैट करें' : '💬 Chat with Artisan'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.rfqOrderBtn}
                onPress={() => handleMakeRfqFromOrder(selectedOrder)}
              >
                <Text style={styles.rfqOrderBtnText}>
                  {selectedLanguage === 'ta' ? '📋 மொத்த RFQ கோரிக்கை விடுக்கவும்' : selectedLanguage === 'hi' ? '📋 इस ऑर्डर का थोक RFQ बनाएं' : '📋 Request Custom Bulk RFQ'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {selectedOrder.status === 'delivered' && (
            <View style={styles.actionSection}>
              <View style={styles.deliveredCompleteCard}>
                <Text style={styles.deliveredCompleteTitle}>
                  ✅ {selectedLanguage === 'ta' ? 'ஆர்டர் விநியோகிக்கப்பட்டது' : selectedLanguage === 'hi' ? 'ऑर्डर सफलतापूर्वक प्राप्त हुआ' : 'Order Delivered & Received'}
                </Text>
                <Text style={styles.deliveredCompleteDesc}>
                  {selectedLanguage === 'ta'
                    ? 'பொருட்கள் வெற்றிகரமாக பெறப்பட்டு எஸ்க்ரோ தொகை கைவினைஞருக்கு விடுவிக்கப்பட்டது. கைவினைஞருக்கு ஆதரவளித்தமைக்கு நன்றி!'
                    : selectedLanguage === 'hi'
                      ? 'सामग्री प्राप्त हो चुकी है और एस्क्रो भुगतान कारीगर को जारी कर दिया गया है। प्रामाणिक भारतीय कारीगरों का समर्थन करने के लिए धन्यवाद!'
                      : 'You have confirmed receipt and escrow funds have been released to the artisan. Thank you for supporting authentic GI crafts!'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.chatActionBtn}
                onPress={() => handleOpenChat(selectedOrder)}
              >
                <Text style={styles.chatActionBtnText}>
                  {selectedLanguage === 'ta' ? '💬 கைவினைஞருடன் அரட்டையடிக்கவும்' : selectedLanguage === 'hi' ? '💬 कारीगर से चैट करें' : '💬 Chat with Artisan'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rfqOrderBtn}
                onPress={() => handleMakeRfqFromOrder(selectedOrder)}
              >
                <Text style={styles.rfqOrderBtnText}>
                  {selectedLanguage === 'ta' ? '📋 மீண்டும் மொத்த RFQ கோரிக்கை விடுக்கவும்' : selectedLanguage === 'hi' ? '📋 इस ऑर्डर का थोक RFQ बनाएं' : '📋 Re-order / Request Custom Bulk RFQ'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      ) : null}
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
  loadingBox: {
    paddingVertical: 50,
    alignItems: 'center',
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: SPACING.md,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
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
    marginBottom: SPACING.xs,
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
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  artisanSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: SPACING.sm,
  },
  escrowBox: {
    backgroundColor: COLORS.greenSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  escrowText: {
    fontSize: 12,
    color: COLORS.deepGreenDark,
    lineHeight: 16,
    fontWeight: '600',
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  actionSection: {
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  stageStatusCard: {
    backgroundColor: COLORS.cream,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stageStatusTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  stageStatusDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  shippedTrackingCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: '#93C5FD',
  },
  shippedTrackingTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E40AF',
    marginBottom: 4,
  },
  shippedTrackingInfo: {
    fontSize: 13,
    color: '#1E3A8A',
    lineHeight: 20,
  },
  deliveredCompleteCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: '#86EFAC',
  },
  deliveredCompleteTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#166534',
    marginBottom: 4,
  },
  deliveredCompleteDesc: {
    fontSize: 13,
    color: '#14532D',
    lineHeight: 18,
  },
  chatActionBtn: {
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#6366F1',
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatActionBtnText: {
    color: '#4338CA',
    fontWeight: '700',
    fontSize: 14,
  },
  segmentTabBar: {
    flexDirection: 'row',
    backgroundColor: '#F3ECE1',
    borderRadius: RADIUS.md,
    padding: 4,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#E6DAC8',
  },
  segmentTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: RADIUS.sm,
  },
  segmentTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78716C',
  },
  segmentTabTextActive: {
    color: COLORS.deepGreen,
    fontWeight: '800',
  },
  offersContainer: {
    gap: SPACING.md,
  },
  offerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  offerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.xs,
  },
  offerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  offerArtisanSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  offerStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  offerStatusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  badgePending: { backgroundColor: '#FEF3C7' },
  badgeTextPending: { color: '#B45309' },
  badgeCountered: { backgroundColor: '#E0F2FE' },
  badgeTextCountered: { color: '#0369A1' },
  badgeAccepted: { backgroundColor: '#DCFCE7' },
  badgeTextAccepted: { color: '#15803D' },
  badgeOrdered: { backgroundColor: '#F3E8FF' },
  badgeTextOrdered: { color: '#7E22CE' },
  badgeRejected: { backgroundColor: '#FEE2E2' },
  badgeTextRejected: { color: '#B91C1C' },
  offerPricingGrid: {
    flexDirection: 'row',
    backgroundColor: '#FAF6EE',
    borderRadius: RADIUS.sm,
    padding: SPACING.xs,
    marginTop: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  offerPriceCol: {
    flex: 1,
    alignItems: 'center',
  },
  offerPriceColLabel: {
    fontSize: 9,
    color: '#78716C',
    textTransform: 'uppercase',
    fontWeight: '700',
  },
  offerPriceColOriginal: {
    fontSize: 12,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
    marginTop: 2,
  },
  offerPriceColOffered: {
    fontSize: 13,
    color: COLORS.deepGreen,
    fontWeight: '800',
    marginTop: 2,
  },
  offerPriceColVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1C1917',
    marginTop: 2,
  },
  offerNoteBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: RADIUS.sm,
    padding: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  offerNoteText: {
    fontSize: 12,
    color: '#4B5563',
    fontStyle: 'italic',
  },
  counterAlertBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginTop: SPACING.xs,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  counterAlertTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E40AF',
  },
  counterAlertNote: {
    fontSize: 12,
    color: '#1E3A8A',
    fontStyle: 'italic',
    marginTop: 2,
  },
  counterActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: SPACING.xs,
  },
  counterAcceptBtn: {
    flex: 2,
    backgroundColor: '#2563EB',
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  counterAcceptBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  counterDeclineBtn: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  counterDeclineBtnText: {
    color: '#4B5563',
    fontWeight: '700',
    fontSize: 12,
  },
  proceedCheckoutBtn: {
    backgroundColor: COLORS.deepGreen,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  proceedCheckoutBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  // Order History List Styles
  orderListContainer: {
    gap: SPACING.md,
    marginBottom: SPACING.xl,
  },
  listSubheading: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textSecondary,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  orderListItemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  orderListCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingBottom: 8,
  },
  orderDateText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  orderStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  orderStatusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#374151',
  },
  badgeDelivered: { backgroundColor: '#DCFCE7' },
  badgeShipped: { backgroundColor: '#E0E7FF' },
  badgeProduction: { backgroundColor: '#FEF3C7' },
  badgeReadyToShip: { backgroundColor: '#E0F2FE' },
  badgeConfirmed: { backgroundColor: '#F3E8FF' },
  badgeEnquiry: { backgroundColor: '#F1F5F9' },
  orderListCardBody: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  orderProductThumb: {
    width: 68,
    height: 68,
    borderRadius: RADIUS.md,
    backgroundColor: '#F3F4F6',
  },
  orderProductThumbPlaceholder: {
    width: 68,
    height: 68,
    borderRadius: RADIUS.md,
    backgroundColor: '#F5F5F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderProductInfo: {
    flex: 1,
    gap: 2,
  },
  orderProductTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  orderProductArtisan: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  orderProductMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  orderProductQty: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  orderProductPrice: {
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.deepGreen,
  },
  orderListCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 8,
  },
  escrowMiniBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  viewDetailsPrompt: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  backToOrdersBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#F3F4F6',
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
    alignSelf: 'flex-start',
  },
  backToOrdersText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  rfqOrderBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: COLORS.deepGreen,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  rfqOrderBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
});
