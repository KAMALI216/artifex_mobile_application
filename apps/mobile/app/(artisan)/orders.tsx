import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Image,
} from 'react-native';
import { router } from 'expo-router';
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
import { resolveProductImages } from '@/services/storageImageResolver';
import { subscribeToArtisanOrders } from '@/services/realtimeLifecycle';
import { offerService, ProductOffer } from '@/services/offerService';

export interface OrderItemDetail {
  id: string;
  productId?: string;
  title: string;
  quantity: number;
  unitPrice: number;
  imageUrl?: string;
}

export interface ArtisanOrder {
  id: string;
  orderNumber: string;
  buyerId?: string;
  buyerName: string;
  buyerPhone?: string;
  buyerLocation?: string;
  items: OrderItemDetail[];
  itemTitle: string;
  quantity: number;
  totalAmount: number;
  status: 'enquiry' | 'confirmed' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered' | 'cancelled';
  paymentStatus: string;
  dueDate: string;
  trackingNo?: string;
  carrier?: string;
  createdAt?: string;
  stageTimestamps?: Record<string, string>;
  note?: string;
}

export default function ArtisanOrdersScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const user = useAuthStore((state) => state.user);
  const isGuest = useAuthStore((state) => state.isGuest);

  const initialOrders: ArtisanOrder[] = [
    {
      id: 'ord-101',
      orderNumber: '#ORD-8421',
      buyerName:
        selectedLanguage === 'ta'
          ? 'கைவினை எம்போரியம், புது தில்லி'
          : selectedLanguage === 'hi'
            ? 'हस्तशिल्प एम्पोरियम, नई दिल्ली'
            : 'Handicraft Emporium, New Delhi',
      buyerLocation: 'New Delhi, Delhi',
      buyerPhone: '+91 98765 43210',
      items: [
        {
          id: 'it-1',
          title:
            selectedLanguage === 'ta'
              ? 'அலங்கார டெரகோட்டா கலச தொகுப்பு'
              : selectedLanguage === 'hi'
                ? 'टेराकोटा सजावटी कलश सेट'
                : 'Decorative Terracotta Kalash Set',
          quantity: 10,
          unitPrice: 1850,
        },
      ],
      itemTitle:
        selectedLanguage === 'ta'
          ? 'அலங்கார டெரகோட்டா கலச தொகுப்பு'
          : selectedLanguage === 'hi'
            ? 'टेराकोटा सजावटी कलश सेट'
            : 'Decorative Terracotta Kalash Set',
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
      buyerName:
        selectedLanguage === 'ta'
          ? 'குளோபல் கிராஃப்ட்ஸ் எக்ஸ்போர்ட், மும்பை'
          : selectedLanguage === 'hi'
            ? 'ग्लोबल क्राफ्ट्स एक्सपोर्ट, मुंबई'
            : 'Global Crafts Export, Mumbai',
      buyerLocation: 'Mumbai, Maharashtra',
      buyerPhone: '+91 98111 22334',
      items: [
        {
          id: 'it-2',
          title:
            selectedLanguage === 'ta'
              ? 'செதுக்கப்பட்ட களிமண் யானை சிற்பம்'
              : selectedLanguage === 'hi'
                ? 'नक्काशीदार मिट्टी के हाथी'
                : 'Carved Clay Elephant Figurine',
          quantity: 5,
          unitPrice: 3200,
        },
      ],
      itemTitle:
        selectedLanguage === 'ta'
          ? 'செதுக்கப்பட்ட களிமண் யானை சிற்பம்'
          : selectedLanguage === 'hi'
            ? 'नक्काशीदार मिट्टी के हाथी'
            : 'Carved Clay Elephant Figurine',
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

  const demoArtisanOffer: ProductOffer = {
    id: 'artisan-offer-1',
    product_id: 'prod-demo-1',
    product_title:
      selectedLanguage === 'ta'
        ? 'அலங்கார டெரகோட்டா கலச தொகுப்பு'
        : selectedLanguage === 'hi'
          ? 'टेराकोटा सजावटी कलश सेट'
          : 'Decorative Terracotta Kalash Set',
    buyer_id: 'buyer-001',
    buyer_name: 'Heritage Crafts Emporium, Delhi',
    artisan_id: user?.id || 'artisan-demo',
    artisan_name: 'You',
    original_price: 1850,
    offered_price: 1550,
    quantity: 10,
    counter_price: null,
    counter_note: null,
    buyer_note: 'Requesting 10 units for corporate gifting display',
    status: 'pending',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const [activeTab, setActiveTab] = useState<'orders' | 'offers'>('orders');
  const [orders, setOrders] = useState<ArtisanOrder[]>(isGuest ? initialOrders : []);
  const [artisanOffers, setArtisanOffers] = useState<ProductOffer[]>(isGuest ? [demoArtisanOffer] : []);
  const [loadingOffers, setLoadingOffers] = useState<boolean>(false);
  const [counteringOffer, setCounteringOffer] = useState<ProductOffer | null>(null);
  const [counterPriceInput, setCounterPriceInput] = useState<string>('');
  const [counterNoteInput, setCounterNoteInput] = useState<string>('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(isGuest ? 'ord-101' : '');
  const [loading, setLoading] = useState<boolean>(!isGuest);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fetchArtisanOffers = async () => {
    if (isGuest) {
      setArtisanOffers([demoArtisanOffer]);
      return;
    }
    if (!user?.id) return;
    setLoadingOffers(true);
    try {
      const data = await offerService.fetchArtisanOffers(user.id);
      setArtisanOffers(data.length > 0 ? data : [demoArtisanOffer]);
    } catch {
      // Ignored
    } finally {
      setLoadingOffers(false);
    }
  };

  useEffect(() => {
    fetchArtisanOffers();
  }, [user?.id, isGuest]);

  const handleAcceptOffer = async (offer: ProductOffer) => {
    speechService.triggerHaptic('success');
    try {
      await offerService.artisanRespond(offer.id, 'accept');
      setArtisanOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, status: 'accepted' } : o))
      );
      const msg =
        selectedLanguage === 'ta'
          ? 'விலை சலுகை ஏற்றுக்கொள்ளப்பட்டது! வாங்குபவர் இப்போது ஆர்டர் செய்யலாம்.'
          : selectedLanguage === 'hi'
            ? 'प्रस्ताव स्वीकार कर लिया गया! खरीदार अब चेकआउट कर सकता है।'
            : 'Offer accepted! The buyer can now proceed to checkout at the agreed price.';
      Alert.alert('Offer Accepted ✓', msg);
      speechService.speak(msg, selectedLanguage);
    } catch {
      Alert.alert('Note', 'Could not accept offer.');
    }
  };

  const handleRejectOffer = async (offer: ProductOffer) => {
    speechService.triggerHaptic('light');
    try {
      await offerService.artisanRespond(offer.id, 'reject');
      setArtisanOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, status: 'rejected' } : o))
      );
      const msg = 'Offer declined.';
      setToastMessage(msg);
    } catch {
      Alert.alert('Note', 'Could not reject offer.');
    }
  };

  const handleSubmitCounter = async () => {
    if (!counteringOffer) return;
    const numPrice = parseFloat(counterPriceInput);
    if (!numPrice || numPrice <= 0) {
      Alert.alert('Invalid Price', 'Please enter a valid counter price.');
      return;
    }

    speechService.triggerHaptic('medium');
    try {
      await offerService.artisanRespond(counteringOffer.id, 'counter', numPrice, counterNoteInput.trim() || undefined);
      setArtisanOffers((prev) =>
        prev.map((o) =>
          o.id === counteringOffer.id
            ? { ...o, status: 'countered', counter_price: numPrice, counter_note: counterNoteInput.trim() || null }
            : o
        )
      );
      setCounteringOffer(null);
      setCounterPriceInput('');
      setCounterNoteInput('');

      const msg = `Counter-offer of ${formatCurrency(numPrice, selectedLanguage)} sent to buyer!`;
      Alert.alert('Counter Sent 🔄', msg);
      speechService.speak(msg, selectedLanguage);
    } catch {
      Alert.alert('Note', 'Could not submit counter-offer.');
    }
  };

  // Reject Modal state
  const [rejectModalOrder, setRejectModalOrder] = useState<ArtisanOrder | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isSubmittingAction, setIsSubmittingAction] = useState<boolean>(false);

  // Shipping Modal state
  const [shippingModalOrder, setShippingModalOrder] = useState<ArtisanOrder | null>(null);
  const [carrier, setCarrier] = useState<string>('India Post (Speed Post)');
  const [trackingNumber, setTrackingNumber] = useState<string>('');
  const [dispatchNote, setDispatchNote] = useState<string>('');

  const fetchOrdersRef = useRef<() => Promise<void>>();

  const fetchOrders = async () => {
    if (isGuest || !user?.id) {
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('orders')
        .select(`
          id,
          status,
          buyer_id,
          subtotal,
          shipping,
          total,
          tracking_no,
          carrier,
          created_at,
          expected_delivery,
          buyer:profiles!orders_buyer_id_fkey(id, full_name, phone, state, district),
          order_items(
            id,
            qty,
            unit_price,
            product_id,
            product:products(
              id,
              title,
              product_images(original_path, thumb_path, is_primary)
            )
          ),
          order_events(status, created_at, note)
        `)
        .eq('artisan_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Orders fetch error:', error.message);
        setOrders([]);
      } else if (data && data.length > 0) {
        const mapped: ArtisanOrder[] = data.map((row: any) => {
          const rawItems = row.order_items || [];
          const mappedItems: OrderItemDetail[] = rawItems.map((it: any) => {
            const pTitle = it.product?.title;
            const title =
              typeof pTitle === 'object' && pTitle !== null
                ? pTitle[selectedLanguage] || pTitle.en || Object.values(pTitle)[0] || 'Handcrafted Craft'
                : pTitle || 'Handcrafted Craft';

            const imgs = it.product?.product_images || [];
            const primaryImg = imgs.find((img: any) => img.is_primary) || imgs[0];
            const resolved = resolveProductImages(primaryImg);
            const imageUrl: string | undefined = resolved.primaryDisplayUrl || resolved.thumbnailUrl;

            return {
              id: it.id,
              productId: it.product_id,
              title,
              quantity: it.qty || 1,
              unitPrice: Number(it.unit_price) || 0,
              imageUrl,
            };
          });

          const totalQty = rawItems.reduce((acc: number, it: any) => acc + (it.qty || 1), 0);
          const firstTitle = mappedItems[0]?.title || 'Handcrafted Order';
          const summaryTitle =
            mappedItems.length > 1
              ? `${firstTitle} +${mappedItems.length - 1} more`
              : firstTitle;

          const buyerObj = Array.isArray(row.buyer) ? row.buyer[0] : row.buyer;
          const buyerName = buyerObj?.full_name || 'Wholesale Buyer';
          const buyerPhone = buyerObj?.phone || '';
          const buyerLocation = [buyerObj?.district, buyerObj?.state].filter(Boolean).join(', ') || 'India';

          let mappedStatus: ArtisanOrder['status'] = 'in_production';
          if (row.status === 'enquiry') mappedStatus = 'enquiry';
          else if (row.status === 'confirmed') mappedStatus = 'confirmed';
          else if (row.status === 'production') mappedStatus = 'in_production';
          else if (row.status === 'ready_to_ship') mappedStatus = 'ready_to_ship';
          else if (row.status === 'shipped') mappedStatus = 'shipped';
          else if (row.status === 'delivered') mappedStatus = 'delivered';
          else if (row.status === 'cancelled') mappedStatus = 'cancelled';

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
            buyerId: row.buyer_id,
            buyerName,
            buyerPhone,
            buyerLocation,
            items: mappedItems,
            itemTitle: summaryTitle,
            quantity: totalQty || 1,
            totalAmount: Number(row.total) || 0,
            status: mappedStatus,
            paymentStatus:
              mappedStatus === 'enquiry'
                ? 'Pending Maker Confirmation'
                : mappedStatus === 'cancelled'
                  ? 'Request Cancelled'
                  : 'Escrow Secured 100%',
            dueDate: row.expected_delivery || 'Estimated 7 days',
            trackingNo: row.tracking_no,
            carrier: row.carrier,
            createdAt: row.created_at,
            stageTimestamps,
          };
        });

        setOrders(mapped);
        setSelectedOrderId((prev) => (mapped.some((o) => o.id === prev) ? prev : mapped[0]?.id || ''));
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.warn('Unexpected error in artisan orders:', err);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  fetchOrdersRef.current = fetchOrders;

  useEffect(() => {
    fetchOrders();
  }, [user?.id, isGuest]);

  // Supabase Realtime Subscription for Artisan Orders (stable channel: orders:artisan:USER_ID)
  useEffect(() => {
    if (isGuest || !user?.id) return;

    const sub = subscribeToArtisanOrders(
      user.id,
      () => {
        fetchOrdersRef.current?.();
      },
      (err) => {
        console.warn('[artisan/orders] Realtime subscription error:', err?.message || err);
      }
    );

    return () => {
      sub.unsubscribe();
    };
  }, [user?.id, isGuest]);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || orders[0];

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'ஆர்டர்கள் மேலாண்மை. உங்கள் தயாரிப்பு நிலையை மாற்றவும், பணம் செலுத்தும் விவரங்களை இங்கே சரிபார்க்கவும்.'
      : selectedLanguage === 'hi'
        ? 'कारीगर ऑर्डर प्रबंधन। यहाँ आप अपने सभी चालू ऑर्डर, उनकी प्रगति, और भुगतान की स्थिति देख सकते हैं।'
        : 'Artisan order management. View production milestones, track fulfillment, and monitor escrow-secured payments.';

  const handleOpenChat = (buyerId?: string) => {
    speechService.triggerHaptic('light');
    if (buyerId) {
      router.push({
        pathname: '/(artisan)/messages' as any,
        params: { buyerId },
      });
    } else {
      router.push('/(artisan)/messages' as any);
    }
  };

  const handleStartProduction = async (orderId: string) => {
    speechService.triggerHaptic('success');
    const todayStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

    setOrders((prev) =>
      prev.map((ord) =>
        ord.id === orderId
          ? {
            ...ord,
            status: 'in_production',
            stageTimestamps: { ...(ord.stageTimestamps || {}), in_production: todayStr },
          }
          : ord
      )
    );

    if (!isGuest && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      try {
        const { error: rpcErr } = await supabase.rpc('transition_order_status', {
          p_order_id: orderId,
          p_new_status: 'in_production',
          p_actor_id: user?.id,
          p_note: 'Production begun by master artisan',
        });

        if (rpcErr) {
          await supabase.from('orders').update({ status: 'in_production' }).eq('id', orderId);
        }
      } catch (e) {
        console.warn('Error starting production in Supabase:', e);
      }
    }

    const toastMsg =
      selectedLanguage === 'ta'
        ? 'உற்பத்தி தொடங்கியது! 🔨'
        : selectedLanguage === 'hi'
          ? 'निर्माण कार्य शुरू हुआ! 🔨'
          : 'Production started! 🔨';
    setToastMessage(toastMsg);
    fetchOrders();
  };

  const handleMarkReadyToShip = async (orderId: string) => {
    speechService.triggerHaptic('success');
    const todayStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

    setOrders((prev) =>
      prev.map((ord) =>
        ord.id === orderId
          ? {
            ...ord,
            status: 'ready_to_ship',
            stageTimestamps: { ...(ord.stageTimestamps || {}), ready_to_ship: todayStr },
          }
          : ord
      )
    );

    if (!isGuest && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      try {
        const { error: rpcErr } = await supabase.rpc('transition_order_status', {
          p_order_id: orderId,
          p_new_status: 'ready_to_ship',
          p_actor_id: user?.id,
          p_note: 'Quality inspection passed. Packed & ready for carrier pickup.',
        });

        if (rpcErr) {
          await supabase.from('orders').update({ status: 'ready_to_ship' }).eq('id', orderId);
        }
      } catch (e) {
        console.warn('Error marking ready to ship in Supabase:', e);
      }
    }

    const toastMsg =
      selectedLanguage === 'ta'
        ? 'பேக்கிங் முடிந்தது! அனுப்பத் தயார் 📦'
        : selectedLanguage === 'hi'
          ? 'पैकिंग पूर्ण! कूरियर के लिए तैयार 📦'
          : 'Order marked Ready to Ship! 📦';
    setToastMessage(toastMsg);
    fetchOrders();
  };

  const handleOpenShippingModal = (order: ArtisanOrder) => {
    speechService.triggerHaptic('medium');
    setShippingModalOrder(order);
    setCarrier('India Post (Speed Post)');
    setTrackingNumber('');
    setDispatchNote('');
  };

  const handleConfirmShipping = async () => {
    if (!shippingModalOrder) return;
    if (!trackingNumber.trim()) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'டிராக்கிங் எண் தேவை' : selectedLanguage === 'hi' ? 'ट्रैकिंग नंबर आवश्यक है' : 'Tracking Number Required',
        selectedLanguage === 'ta'
          ? 'வாங்குபவர் கண்காணிக்க ஏதுவாக டிராக்கிங் / ரசீது எண்ணை உள்ளிடவும்.'
          : selectedLanguage === 'hi'
            ? 'कृपया पार्सल ट्रैकिंग / रसीद नंबर दर्ज करें।'
            : 'Please enter the tracking / AWB receipt number for the buyer to track the shipment.'
      );
      return;
    }

    setIsSubmittingAction(true);
    speechService.triggerHaptic('success');
    const orderId = shippingModalOrder.id;
    const cleanCarrier = carrier.trim();
    const cleanTracking = trackingNumber.trim();
    const cleanNote = dispatchNote.trim() || `Dispatched via ${cleanCarrier} with tracking ${cleanTracking}`;
    const todayStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

    setOrders((prev) =>
      prev.map((ord) =>
        ord.id === orderId
          ? {
            ...ord,
            status: 'shipped',
            carrier: cleanCarrier,
            trackingNo: cleanTracking,
            stageTimestamps: { ...(ord.stageTimestamps || {}), shipped: todayStr },
          }
          : ord
      )
    );

    if (!isGuest && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      try {
        const { error: rpcErr } = await supabase.rpc('transition_order_status', {
          p_order_id: orderId,
          p_new_status: 'shipped',
          p_actor_id: user?.id,
          p_carrier: cleanCarrier,
          p_tracking_no: cleanTracking,
          p_note: cleanNote,
        });

        if (rpcErr) {
          await supabase
            .from('orders')
            .update({
              status: 'shipped',
              carrier: cleanCarrier,
              tracking_no: cleanTracking,
            })
            .eq('id', orderId);
        }

        if (shippingModalOrder.buyerId) {
          await supabase.from('notifications').insert({
            user_id: shippingModalOrder.buyerId,
            type: 'order_shipped',
            payload: {
              order_id: orderId,
              carrier: cleanCarrier,
              tracking_no: cleanTracking,
              message: `Your handcrafted order has been dispatched via ${cleanCarrier} (Tracking: ${cleanTracking}).`,
            },
          });
        }
      } catch (e) {
        console.warn('Error confirming shipment in Supabase:', e);
      }
    }

    setToastMessage(
      selectedLanguage === 'ta'
        ? 'பொருட்கள் அனுப்பப்பட்டது! வாங்குபவருக்கு டிராக்கிங் விவரம் தெரிவிக்கப்பட்டது ✓'
        : selectedLanguage === 'hi'
          ? 'शिल्प भेज दिया गया! ट्रैकिंग विवरण खरीदार को भेजा गया ✓'
          : 'Shipment dispatched! Tracking sent to buyer ✓'
    );
    setShippingModalOrder(null);
    setIsSubmittingAction(false);
    fetchOrders();
  };

  const handleConfirmEnquiry = (order: ArtisanOrder) => {
    speechService.triggerHaptic('success');
    Alert.alert(
      selectedLanguage === 'ta' ? 'ஆர்டரை ஏற்கவும்' : selectedLanguage === 'hi' ? 'ऑर्डर स्वीकार करें' : 'Confirm Buyer Request',
      selectedLanguage === 'ta'
        ? `"${order.itemTitle}" ஆர்டரை ஏற்று உற்பத்தியைத் தொடங்க விரும்புகிறீர்களா?`
        : selectedLanguage === 'hi'
          ? `क्या आप "${order.itemTitle}" के ऑर्डर को स्वीकार कर निर्माण शुरू करना चाहते हैं?`
          : `Accept wholesale request for "${order.itemTitle}" (${formatCurrency(order.totalAmount, selectedLanguage)})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: selectedLanguage === 'ta' ? 'ஏற்றுக்கொள்' : selectedLanguage === 'hi' ? 'स्वीकारें' : 'Confirm Order',
          onPress: async () => {
            setIsSubmittingAction(true);
            try {
              if (!isGuest) {
                const { error: rpcErr } = await supabase.rpc('transition_order_status', {
                  p_order_id: order.id,
                  p_new_status: 'confirmed',
                  p_actor_id: user?.id,
                  p_note: 'Wholesale request accepted by artisan maker',
                });

                if (rpcErr) {
                  await supabase.from('orders').update({ status: 'confirmed' }).eq('id', order.id);
                }

                if (order.buyerId) {
                  await supabase.from('notifications').insert({
                    user_id: order.buyerId,
                    type: 'order_confirmed',
                    payload: {
                      order_id: order.id,
                      message: 'Great news! Your craft wholesale request was accepted by the artisan.',
                    },
                  });
                }
              }

              setOrders((prev) =>
                prev.map((o) => (o.id === order.id ? { ...o, status: 'confirmed' } : o))
              );

              const msg =
                selectedLanguage === 'ta'
                  ? 'ஆர்டர் உறுதி செய்யப்பட்டது! உற்பத்தியைத் தொடங்கலாம் ✓'
                  : selectedLanguage === 'hi'
                    ? 'ऑर्डर स्वीकृत! निर्माण शुरू किया जा सकता है ✓'
                    : 'Buyer request confirmed! Order in preparation ✓';
              setToastMessage(msg);
              speechService.speak(msg, selectedLanguage);
              fetchOrders();
            } catch (err) {
              console.warn('Confirm request error:', err);
            } finally {
              setIsSubmittingAction(false);
            }
          },
        },
      ]
    );
  };

  const handleRejectEnquiry = async () => {
    if (!rejectModalOrder) return;
    setIsSubmittingAction(true);
    speechService.triggerHaptic('medium');

    const noteReason = rejectReason.trim() || 'Artisan is currently unable to fulfill requested batch size';

    try {
      if (!isGuest) {
        const { error: rpcErr } = await supabase.rpc('transition_order_status', {
          p_order_id: rejectModalOrder.id,
          p_new_status: 'cancelled',
          p_actor_id: user?.id,
          p_note: noteReason,
        });

        if (rpcErr) {
          await supabase.from('orders').update({ status: 'cancelled' }).eq('id', rejectModalOrder.id);
        }

        if (rejectModalOrder.buyerId) {
          await supabase.from('notifications').insert({
            user_id: rejectModalOrder.buyerId,
            type: 'order_cancelled',
            payload: {
              order_id: rejectModalOrder.id,
              message: `Buyer request declined by artisan: ${noteReason}`,
            },
          });
        }
      }

      setOrders((prev) =>
        prev.map((o) => (o.id === rejectModalOrder.id ? { ...o, status: 'cancelled' } : o))
      );

      const msg =
        selectedLanguage === 'ta'
          ? 'கோரிக்கை நிராகரிக்கப்பட்டது'
          : selectedLanguage === 'hi'
            ? 'अनुरोध अस्वीकार कर दिया गया'
            : 'Buyer request declined';
      setToastMessage(msg);
      setRejectModalOrder(null);
      setRejectReason('');
      fetchOrders();
    } catch (err) {
      console.warn('Reject request error:', err);
    } finally {
      setIsSubmittingAction(false);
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

      {/* Guest Mode Indicator */}
      {isGuest && (
        <View style={styles.guestBanner}>
          <Text style={styles.guestBannerText}>
            🌟 {selectedLanguage === 'ta' ? 'டெமோ ஆர்டர்கள் காட்சி' : selectedLanguage === 'hi' ? 'डेमो ऑर्डर पूर्वावलोकन' : 'Guest Demo Orders Preview'}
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
            fetchArtisanOffers();
          }}
        >
          <Text style={[styles.segmentTabText, activeTab === 'offers' && styles.segmentTabTextActive]}>
            🤝 {selectedLanguage === 'ta' ? `விலை பேரம் (${artisanOffers.length})` : selectedLanguage === 'hi' ? `मूलभाव प्रस्ताव (${artisanOffers.length})` : `Price Offers (${artisanOffers.length})`}
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'offers' ? (
        loadingOffers ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.terracotta} />
          </View>
        ) : artisanOffers.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>🤝</Text>
            <Text style={styles.emptyTitle}>
              {selectedLanguage === 'ta' ? 'விலை சலுகைகள் எதுவும் இல்லை' : selectedLanguage === 'hi' ? 'कोई मूल्य प्रस्ताव नहीं मिला' : 'No price negotiation offers'}
            </Text>
            <Text style={styles.emptySub}>
              {selectedLanguage === 'ta'
                ? 'வாங்குபவர்கள் உங்கள் கைவினைப் பொருட்களுக்கு விலை பேரம் பேசும் போது அவை இங்கே தோன்றும்.'
                : selectedLanguage === 'hi'
                  ? 'जब खरीदार आपके शिल्पों के लिए मोलभाव करेंगे, वे प्रस्ताव यहाँ दिखाई देंगे।'
                  : 'Direct negotiation offers and wholesale price proposals from buyers will appear here in real time.'}
            </Text>
          </View>
        ) : (
          <View style={styles.offersContainer}>
            {artisanOffers.map((offer) => {
              const isAccepted = offer.status === 'accepted';
              const isCountered = offer.status === 'countered';
              const isRejected = offer.status === 'rejected';
              const isOrdered = offer.status === 'ordered';
              const isPending = offer.status === 'pending';

              const displayProposedPrice = offer.counter_price || offer.offered_price;

              return (
                <View key={offer.id} style={styles.offerCard}>
                  <View style={styles.offerHeaderRow}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.offerTitle}>{offer.product_title || 'Handcrafted Craft'}</Text>
                      <Text style={styles.offerBuyerSub}>
                        👤 {offer.buyer_name || 'Wholesale Buyer'}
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
                            ? '🔄 Counter Sent'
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
                      <Text style={styles.offerPriceColLabel}>Buyer Offer</Text>
                      <Text style={styles.offerPriceColOffered}>{formatCurrency(offer.offered_price, selectedLanguage)}</Text>
                    </View>
                    <View style={styles.offerPriceCol}>
                      <Text style={styles.offerPriceColLabel}>Volume</Text>
                      <Text style={styles.offerPriceColVal}>{offer.quantity} units</Text>
                    </View>
                    <View style={styles.offerPriceCol}>
                      <Text style={styles.offerPriceColLabel}>Total Value</Text>
                      <Text style={styles.offerPriceColVal}>{formatCurrency(displayProposedPrice * offer.quantity, selectedLanguage)}</Text>
                    </View>
                  </View>

                  {offer.buyer_note ? (
                    <View style={styles.offerNoteBox}>
                      <Text style={styles.offerNoteText}>📝 Buyer Note: "{offer.buyer_note}"</Text>
                    </View>
                  ) : null}

                  {isCountered && (
                    <View style={styles.counterAlertBox}>
                      <Text style={styles.counterAlertTitle}>
                        🔄 You countered at: {formatCurrency(offer.counter_price || 0, selectedLanguage)} / unit
                      </Text>
                      {offer.counter_note ? (
                        <Text style={styles.counterAlertNote}>"{offer.counter_note}"</Text>
                      ) : null}
                    </View>
                  )}

                  {isPending && (
                    <View style={styles.offerActionBtnsRow}>
                      <TouchableOpacity
                        style={styles.acceptOfferBtn}
                        onPress={() => handleAcceptOffer(offer)}
                      >
                        <Text style={styles.acceptOfferBtnText}>
                          ✓ Accept ({formatCurrency(offer.offered_price, selectedLanguage)})
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.counterOfferBtn}
                        onPress={() => {
                          setCounteringOffer(offer);
                          setCounterPriceInput(String(Math.round((offer.original_price + offer.offered_price) / 2)));
                          setCounterNoteInput('');
                        }}
                      >
                        <Text style={styles.counterOfferBtnText}>💬 Counter</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.rejectOfferBtn}
                        onPress={() => handleRejectOffer(offer)}
                      >
                        <Text style={styles.rejectOfferBtnText}>✕ Decline</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )
      ) : loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={COLORS.terracotta} />
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyIcon}>📦</Text>
          <Text style={styles.emptyTitle}>
            {selectedLanguage === 'ta' ? 'ஆர்டர்கள் எதுவும் இல்லை' : selectedLanguage === 'hi' ? 'कोई ऑर्डर नहीं मिला' : 'No orders received yet'}
          </Text>
          <Text style={styles.emptySub}>
            {selectedLanguage === 'ta'
              ? 'வாங்குபவர்கள் உங்கள் கைவினைப் பொருட்களை வாங்கும் போது புதிய ஆர்டர்கள் இங்கே பட்டியலிடப்படும்.'
              : selectedLanguage === 'hi'
                ? 'जब खरीदार आपके शिल्पों के लिए ऑर्डर देंगे, वे यहाँ दिखाई देंगे।'
                : 'Confirmed wholesale orders and custom requests from buyers will appear here in real time.'}
          </Text>
        </View>
      ) : (
        <>
          {/* Order Selector Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
            {orders.map((ord) => {
              const isSelected = ord.id === selectedOrderId;
              const isEnquiry = ord.status === 'enquiry';
              return (
                <TouchableOpacity
                  key={ord.id}
                  style={[
                    styles.orderChip,
                    isSelected && styles.orderChipActive,
                    isEnquiry && styles.enquiryChip,
                  ]}
                  onPress={() => setSelectedOrderId(ord.id)}
                >
                  <Text
                    style={[
                      styles.orderChipText,
                      isSelected && styles.orderChipTextActive,
                      isEnquiry && !isSelected && styles.enquiryChipText,
                    ]}
                  >
                    {isEnquiry ? '📥 ' : ''}{ord.orderNumber} ({formatCurrency(ord.totalAmount, selectedLanguage)})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {selectedOrder && (
            <>
              {/* If Order is an 'enquiry' (Buyer Request), show dedicated Request Action Card */}
              {selectedOrder.status === 'enquiry' ? (
                <View style={styles.enquiryCard}>
                  <View style={styles.enquiryBadgeRow}>
                    <View style={styles.enquiryLiveBadge}>
                      <Text style={styles.enquiryLiveBadgeText}>📥 INCOMING BUYER REQUEST</Text>
                    </View>
                    <Text style={styles.enquiryDueText}>📅 {selectedOrder.dueDate}</Text>
                  </View>

                  <Text style={styles.enquiryBuyerName}>
                    👤 {selectedOrder.buyerName}
                  </Text>
                  <Text style={styles.enquiryBuyerLocation}>
                    📍 {selectedOrder.buyerLocation} {selectedOrder.buyerPhone ? `• 📞 ${selectedOrder.buyerPhone}` : ''}
                  </Text>

                  {/* Multi-product Item Details */}
                  <View style={styles.itemsDivider} />
                  <Text style={styles.itemsHeader}>Requested Craft Items:</Text>
                  {selectedOrder.items.map((item, idx) => (
                    <View key={item.id || idx} style={styles.enquiryItemRow}>
                      {item.imageUrl ? (
                        <Image source={{ uri: item.imageUrl }} style={styles.itemThumb} />
                      ) : (
                        <View style={styles.itemThumbPlaceholder}>
                          <Text style={styles.itemThumbPlaceholderText}>🏺</Text>
                        </View>
                      )}
                      <View style={{ flex: 1, marginLeft: SPACING.sm }}>
                        <Text style={styles.enquiryItemTitle}>{item.title}</Text>
                        <Text style={styles.enquiryItemQty}>
                          Qty: {item.quantity} × {formatCurrency(item.unitPrice, selectedLanguage)}
                        </Text>
                      </View>
                      <Text style={styles.enquiryItemSubtotal}>
                        {formatCurrency(item.quantity * item.unitPrice, selectedLanguage)}
                      </Text>
                    </View>
                  ))}

                  <View style={styles.enquiryTotalRow}>
                    <Text style={styles.enquiryTotalLabel}>Total Request Value:</Text>
                    <Text style={styles.enquiryTotalAmount}>
                      {formatCurrency(selectedOrder.totalAmount, selectedLanguage)}
                    </Text>
                  </View>

                  <View style={styles.enquiryActionsRow}>
                    <TouchableOpacity
                      style={[styles.enquiryBtn, styles.chatActionBtn]}
                      onPress={() => handleOpenChat(selectedOrder.buyerId)}
                    >
                      <Text style={styles.chatActionBtnText}>
                        {selectedLanguage === 'ta' ? '💬 அரட்டை / பதில்' : selectedLanguage === 'hi' ? '💬 चैट / जवाब' : '💬 Open Chat / Reply'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.enquiryBtn, styles.rejectBtn]}
                      onPress={() => setRejectModalOrder(selectedOrder)}
                      disabled={isSubmittingAction}
                    >
                      <Text style={styles.rejectBtnText}>
                        {selectedLanguage === 'ta' ? '✕ நிராகரி' : selectedLanguage === 'hi' ? '✕ अस्वीकार' : '✕ Decline'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.enquiryBtn, styles.confirmBtn]}
                      onPress={() => handleConfirmEnquiry(selectedOrder)}
                      disabled={isSubmittingAction}
                    >
                      <Text style={styles.confirmBtnText}>
                        {selectedLanguage === 'ta' ? '✓ ஏற்கவும்' : selectedLanguage === 'hi' ? '✓ स्वीकारें' : '✓ Confirm Enquiry'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                /* Standard Confirmed/Production Order Summary Card */
                <View style={styles.orderSummaryCard}>
                  <View style={styles.summaryHeader}>
                    <View style={{ flex: 1, marginRight: SPACING.sm }}>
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
                    <Text style={styles.buyerContact}>
                      📍 {selectedOrder.buyerLocation} {selectedOrder.buyerPhone ? `• 📞 ${selectedOrder.buyerPhone}` : ''}
                    </Text>
                    <Text style={styles.paymentInfo}>🛡️ {selectedOrder.paymentStatus}</Text>
                  </View>

                  {/* Multi-product items list if multi-item order */}
                  {selectedOrder.items.length > 0 && (
                    <View style={styles.multiItemsBox}>
                      {selectedOrder.items.map((it, idx) => (
                        <View key={it.id || idx} style={styles.multiItemRow}>
                          <Text style={styles.multiItemTitle}>• {it.title}</Text>
                          <Text style={styles.multiItemQty}>
                            {it.quantity} × {formatCurrency(it.unitPrice, selectedLanguage)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View style={styles.qtyRow}>
                    <Text style={styles.qtyText}>
                      {selectedLanguage === 'ta'
                        ? `மொத்த அளவு: ${selectedOrder.quantity} அலகுகள்`
                        : selectedLanguage === 'hi'
                          ? `कुल मात्रा: ${selectedOrder.quantity} नग`
                          : `Total Quantity: ${selectedOrder.quantity} units`}
                    </Text>
                    <Text style={styles.dueText}>
                      {selectedLanguage === 'ta'
                        ? `இறுதி தேதி: ${selectedOrder.dueDate}`
                        : selectedLanguage === 'hi'
                          ? `तैयारी की अंतिम तिथि: ${selectedOrder.dueDate}`
                          : `Due: ${selectedOrder.dueDate}`}
                    </Text>
                  </View>
                </View>
              )}

              {/* Status Timeline */}
              {selectedOrder.status !== 'cancelled' && (
                <>
                  <Text style={styles.timelineHeading}>
                    {selectedLanguage === 'ta'
                      ? 'உற்பத்தி & விநியோக மைல்கற்கள்'
                      : selectedLanguage === 'hi'
                        ? 'उत्पादन व डिलीवरी स्थिति'
                        : 'Production & Delivery Milestones'}
                  </Text>
                  <StatusTimeline
                    currentStatus={selectedOrder.status === 'enquiry' ? 'enquiry' : selectedOrder.status}
                    steps={buildDefaultOrderSteps(selectedLanguage, selectedOrder.stageTimestamps)}
                    languageCode={selectedLanguage}
                  />
                </>
              )}

              {/* Stage 2: Confirmed -> Start Production */}
              {selectedOrder.status === 'confirmed' && (
                <View style={styles.actionSection}>
                  <Button
                    title={
                      selectedLanguage === 'ta'
                        ? 'உற்பத்தியைத் தொடங்கு 🔨'
                        : selectedLanguage === 'hi'
                          ? 'उत्पादन शुरू करें 🔨'
                          : 'Start Production 🔨'
                    }
                    variant="primary"
                    size="large"
                    onPress={() => handleStartProduction(selectedOrder.id)}
                    accessibilityLabel="Start production"
                  />
                  <TouchableOpacity
                    style={styles.secondaryChatBtn}
                    onPress={() => handleOpenChat(selectedOrder.buyerId)}
                  >
                    <Text style={styles.secondaryChatBtnText}>
                      {selectedLanguage === 'ta' ? '💬 வாங்குபவருக்கு செய்தி அனுப்பவும்' : selectedLanguage === 'hi' ? '💬 खरीदार को संदेश भेजें' : '💬 Message Buyer'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Stage 3: In Production -> Mark Ready to Ship */}
              {selectedOrder.status === 'in_production' && (
                <View style={styles.actionSection}>
                  <Button
                    title={
                      selectedLanguage === 'ta'
                        ? 'அனுப்பத் தயார் எனக் குறிக்கவும் 📦'
                        : selectedLanguage === 'hi'
                          ? 'भेजने को तैयार मार्क करें 📦'
                          : 'Mark Ready to Ship 📦'
                    }
                    variant="green"
                    size="large"
                    onPress={() => handleMarkReadyToShip(selectedOrder.id)}
                    accessibilityLabel="Mark order ready to ship"
                  />
                  <TouchableOpacity
                    style={styles.secondaryChatBtn}
                    onPress={() => handleOpenChat(selectedOrder.buyerId)}
                  >
                    <Text style={styles.secondaryChatBtnText}>
                      {selectedLanguage === 'ta' ? '💬 வாங்குபவருக்கு செய்தி அனுப்பவும்' : selectedLanguage === 'hi' ? '💬 खरीदार को संदेश भेजें' : '💬 Message Buyer'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Stage 4: Ready to Ship -> Shipping Confirmation Modal */}
              {selectedOrder.status === 'ready_to_ship' && (
                <View style={styles.actionSection}>
                  <Button
                    title={
                      selectedLanguage === 'ta'
                        ? 'அனுப்புதலை உறுதிப்படுத்து 🚚'
                        : selectedLanguage === 'hi'
                          ? 'शिपिंग पुष्टि व ट्रैकिंग दर्ज करें 🚚'
                          : 'Shipping Confirmation 🚚'
                    }
                    variant="primary"
                    size="large"
                    onPress={() => handleOpenShippingModal(selectedOrder)}
                    accessibilityLabel="Shipping Confirmation and Tracking"
                  />
                  <TouchableOpacity
                    style={styles.secondaryChatBtn}
                    onPress={() => handleOpenChat(selectedOrder.buyerId)}
                  >
                    <Text style={styles.secondaryChatBtnText}>
                      {selectedLanguage === 'ta' ? '💬 வாங்குபவருக்கு செய்தி அனுப்பவும்' : selectedLanguage === 'hi' ? '💬 खरीदार को संदेश भेजें' : '💬 Message Buyer'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Stage 5: Shipped -> In Transit Summary (Awaiting Buyer Confirmation) */}
              {selectedOrder.status === 'shipped' && (
                <View style={styles.shippedSummaryCard}>
                  <Text style={styles.shippedTitle}>
                    🚚 {selectedLanguage === 'ta' ? 'பொருட்கள் அனுப்பப்பட்டன' : selectedLanguage === 'hi' ? 'सामग्री पारगमन में है' : 'Order Dispatched & In Transit'}
                  </Text>
                  <Text style={styles.shippedDetails}>
                    {selectedLanguage === 'ta' ? 'கூரியர்: ' : selectedLanguage === 'hi' ? 'कूरियर: ' : 'Carrier: '}
                    <Text style={{ fontWeight: '800', color: COLORS.textPrimary }}>{selectedOrder.carrier || 'Logistics Partner'}</Text>
                    {'\n'}
                    {selectedLanguage === 'ta' ? 'டிராக்கிங் எண்: ' : selectedLanguage === 'hi' ? 'ट्रैकिंग संख्या: ' : 'Tracking #: '}
                    <Text style={{ fontWeight: '800', color: COLORS.textPrimary }}>{selectedOrder.trackingNo || 'AWB Generated'}</Text>
                  </Text>
                  <View style={styles.waitingBuyerNotice}>
                    <Text style={styles.waitingBuyerText}>
                      ⏳ {selectedLanguage === 'ta' ? 'வாங்குபவர் பொருட்களைப் பெற்று ஒப்புதல் அளித்தவுடன் எஸ்க்ரோ தொகை விடுவிக்கப்படும்.' : selectedLanguage === 'hi' ? 'खरीदार द्वारा डिलीवरी सत्यापन के बाद एस्क्रो से भुगतान जारी होगा।' : 'Awaiting buyer delivery inspection. Funds are secured in escrow.'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.secondaryChatBtn}
                    onPress={() => handleOpenChat(selectedOrder.buyerId)}
                  >
                    <Text style={styles.secondaryChatBtnText}>
                      {selectedLanguage === 'ta' ? '💬 வாங்குபவருக்கு செய்தி அனுப்பவும்' : selectedLanguage === 'hi' ? '💬 खरीदार को संदेश भेजें' : '💬 Message Buyer'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Stage 6: Delivered -> Completed */}
              {selectedOrder.status === 'delivered' && (
                <View style={styles.deliveredSummaryCard}>
                  <Text style={styles.deliveredTitle}>
                    ✅ {selectedLanguage === 'ta' ? 'ஆர்டர் நிறைவடைந்தது' : selectedLanguage === 'hi' ? 'ऑर्डर सफलतापूर्वक पूरा हुआ' : 'Order Completed & Delivered'}
                  </Text>
                  <Text style={styles.deliveredDesc}>
                    {selectedLanguage === 'ta'
                      ? 'வாங்குபவர் பொருட்களைப் பெற்றுக் கொண்டார். எஸ்க்ரோ தொகை உங்கள் கணக்கில் வரவு வைக்கப்பட்டது.'
                      : selectedLanguage === 'hi'
                        ? 'खरीदार ने सामग्री प्राप्त कर ली है। एस्क्रो भुगतान आपके खाते में जमा हो गया है।'
                        : 'Buyer has verified receipt. Escrow payment has been settled to your account.'}
                  </Text>
                  <TouchableOpacity
                    style={styles.secondaryChatBtn}
                    onPress={() => handleOpenChat(selectedOrder.buyerId)}
                  >
                    <Text style={styles.secondaryChatBtnText}>
                      {selectedLanguage === 'ta' ? '💬 வாங்குபவருடன் அரட்டையடிக்கவும்' : selectedLanguage === 'hi' ? '💬 खरीदार से चैट करें' : '💬 Chat with Buyer'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}
        </>
      )}

      {/* Reject Reason Modal */}
      {rejectModalOrder && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setRejectModalOrder(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Reject Buyer Request</Text>
              <Text style={styles.modalSubtitle}>
                Please state a reason for declining this craft request for {rejectModalOrder.orderNumber}:
              </Text>

              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Raw material shortage, production schedule booked"
                value={rejectReason}
                onChangeText={setRejectReason}
                multiline
                numberOfLines={3}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalCancelBtn]}
                  onPress={() => {
                    setRejectModalOrder(null);
                    setRejectReason('');
                  }}
                >
                  <Text style={styles.modalCancelBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalConfirmRejectBtn]}
                  onPress={handleRejectEnquiry}
                  disabled={isSubmittingAction}
                >
                  <Text style={styles.modalConfirmRejectText}>
                    {isSubmittingAction ? 'Declining...' : 'Decline Request'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Shipping Confirmation & Tracking Modal */}
      {shippingModalOrder && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShippingModalOrder(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { maxWidth: 420 }]}>
              <Text style={[styles.modalTitle, { color: COLORS.terracotta }]}>
                🚚 {selectedLanguage === 'ta' ? 'அனுப்புதலை உறுதிப்படுத்து' : selectedLanguage === 'hi' ? 'शिपिंग पुष्टि व ट्रैकिंग' : 'Shipping Confirmation'}
              </Text>
              <Text style={styles.modalSubtitle}>
                {selectedLanguage === 'ta'
                  ? `${shippingModalOrder.orderNumber} ஆர்டருக்கான கூரியர் சேவை மற்றும் டிராக்கிங் எண்ணை உள்ளிடவும்:`
                  : selectedLanguage === 'hi'
                    ? `${shippingModalOrder.orderNumber} के लिए कूरियर पार्टनर व ट्रैकिंग नंबर दर्ज करें:`
                    : `Enter courier and tracking details for ${shippingModalOrder.orderNumber}:`}
              </Text>

              {/* Courier Selection Pills */}
              <Text style={styles.inputLabel}>
                {selectedLanguage === 'ta' ? 'கூரியர் சேவை:' : selectedLanguage === 'hi' ? 'कूरियर पार्टनर:' : 'Logistics Partner:'}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: SPACING.sm }}>
                {['India Post (Speed Post)', 'Delhivery', 'Blue Dart', 'DTDC', 'Professional Couriers'].map((cName) => (
                  <TouchableOpacity
                    key={cName}
                    style={[styles.carrierChip, carrier === cName && styles.carrierChipActive]}
                    onPress={() => setCarrier(cName)}
                  >
                    <Text style={[styles.carrierChipText, carrier === cName && styles.carrierChipTextActive]}>
                      {cName}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.inputLabel}>
                {selectedLanguage === 'ta' ? 'டிராக்கிங் / ரசீது எண் (AWB):' : selectedLanguage === 'hi' ? 'ट्रैकिंग / रसीद नंबर:' : 'Tracking / AWB Number:'}
              </Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. IN9876543210 or DEL123456"
                value={trackingNumber}
                onChangeText={setTrackingNumber}
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="characters"
              />

              <Text style={styles.inputLabel}>
                {selectedLanguage === 'ta' ? 'குறிப்பு (விருப்பத்தேர்வு):' : selectedLanguage === 'hi' ? 'नोट (वैकल्पिक):' : 'Optional Dispatch Note:'}
              </Text>
              <TextInput
                style={[styles.modalInput, { minHeight: 48 }]}
                placeholder="e.g. Double-wall corrugated carton packing"
                value={dispatchNote}
                onChangeText={setDispatchNote}
                placeholderTextColor={COLORS.textMuted}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalCancelBtn]}
                  onPress={() => setShippingModalOrder(null)}
                >
                  <Text style={styles.modalCancelBtnText}>
                    {selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'रद्द करें' : 'Cancel'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalConfirmShipBtn]}
                  onPress={handleConfirmShipping}
                  disabled={isSubmittingAction}
                >
                  <Text style={styles.modalConfirmShipText}>
                    {isSubmittingAction
                      ? 'Confirming...'
                      : selectedLanguage === 'ta'
                        ? 'அனுப்புதலை உறுதிப்படுத்து 🚚'
                        : selectedLanguage === 'hi'
                          ? 'भेजना पुष्ट करें 🚚'
                          : 'Confirm Dispatch 🚚'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Counter-Offer Modal */}
      {counteringOffer && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setCounteringOffer(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { maxWidth: 420 }]}>
              <Text style={[styles.modalTitle, { color: COLORS.deepGreen }]}>
                💬 Send Counter-Offer
              </Text>
              <Text style={styles.modalSubtitle}>
                Propose a new unit price for {counteringOffer.product_title} ({counteringOffer.quantity} units requested):
              </Text>

              <Text style={styles.fieldLabel}>Counter Unit Price (₹):</Text>
              <TextInput
                style={styles.modalInput}
                keyboardType="numeric"
                placeholder="₹"
                value={counterPriceInput}
                onChangeText={setCounterPriceInput}
              />

              <Text style={[styles.fieldLabel, { marginTop: 4 }]}>Note to Buyer (Optional):</Text>
              <TextInput
                style={[styles.modalInput, { minHeight: 60 }]}
                placeholder="e.g. Can do this price if packaged in bulk bundles"
                value={counterNoteInput}
                onChangeText={setCounterNoteInput}
                multiline
                numberOfLines={3}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalCancelBtn]}
                  onPress={() => setCounteringOffer(null)}
                >
                  <Text style={styles.modalCancelBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: COLORS.deepGreen }]}
                  onPress={handleSubmitCounter}
                >
                  <Text style={[styles.modalConfirmRejectText, { color: '#FFFFFF' }]}>
                    Send Counter →
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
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
  enquiryChip: {
    borderColor: '#F59E0B',
    backgroundColor: '#FEF3C7',
  },
  enquiryChipText: {
    color: '#B45309',
    fontWeight: '700',
  },
  orderChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  orderChipTextActive: {
    color: COLORS.textInverse,
  },
  enquiryCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1.5,
    borderColor: '#FCD34D',
    marginBottom: SPACING.md,
  },
  enquiryBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  enquiryLiveBadge: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  enquiryLiveBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  enquiryDueText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  enquiryBuyerName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#78350F',
    marginTop: 2,
  },
  enquiryBuyerLocation: {
    fontSize: 12,
    color: '#92400E',
    marginTop: 2,
    marginBottom: SPACING.xs,
  },
  itemsDivider: {
    height: 1,
    backgroundColor: '#FDE68A',
    marginVertical: SPACING.sm,
  },
  itemsHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: '#78350F',
    marginBottom: 6,
  },
  enquiryItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
    padding: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#FEF08A',
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.xs,
  },
  itemThumbPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.xs,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemThumbPlaceholderText: {
    fontSize: 20,
  },
  enquiryItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  enquiryItemQty: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  enquiryItemSubtotal: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  enquiryTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
  },
  enquiryTotalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#78350F',
  },
  enquiryTotalAmount: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.deepGreen,
  },
  enquiryActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: SPACING.md,
  },
  enquiryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#EF4444',
  },
  rejectBtnText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 13,
  },
  confirmBtn: {
    backgroundColor: COLORS.deepGreen,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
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
  buyerContact: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  paymentInfo: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '600',
    marginTop: 4,
  },
  multiItemsBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F0ECE4',
  },
  multiItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  multiItemTitle: {
    fontSize: 13,
    color: COLORS.textPrimary,
    flex: 1,
  },
  multiItemQty: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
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
    gap: SPACING.sm,
  },
  chatActionBtn: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#6366F1',
  },
  chatActionBtnText: {
    color: '#4338CA',
    fontWeight: '700',
    fontSize: 12,
  },
  secondaryChatBtn: {
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#6366F1',
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
  secondaryChatBtnText: {
    color: '#4338CA',
    fontWeight: '700',
    fontSize: 14,
  },
  shippedSummaryCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    marginTop: SPACING.md,
  },
  shippedTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E40AF',
    marginBottom: 4,
  },
  shippedDetails: {
    fontSize: 13,
    color: '#1E3A8A',
    lineHeight: 20,
  },
  waitingBuyerNotice: {
    backgroundColor: '#DBEAFE',
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    marginTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  waitingBuyerText: {
    fontSize: 12,
    color: '#1E40AF',
    fontWeight: '600',
    lineHeight: 16,
  },
  deliveredSummaryCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    marginTop: SPACING.md,
  },
  deliveredTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#166534',
    marginBottom: 4,
  },
  deliveredDesc: {
    fontSize: 13,
    color: '#14532D',
    marginBottom: SPACING.sm,
    lineHeight: 18,
  },
  carrierChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    marginRight: 8,
  },
  carrierChipActive: {
    borderColor: COLORS.terracotta,
    backgroundColor: COLORS.terracottaLight,
  },
  carrierChipText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  carrierChipTextActive: {
    color: COLORS.terracottaDark,
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  modalConfirmShipBtn: {
    backgroundColor: COLORS.terracotta,
  },
  modalConfirmShipText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 380,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#DC2626',
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 12,
    lineHeight: 18,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#44403C',
    marginBottom: 4,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: RADIUS.md,
    padding: 10,
    fontSize: 14,
    color: COLORS.textPrimary,
    marginBottom: 16,
    textAlignVertical: 'top',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-end',
  },
  modalBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  modalCancelBtn: {
    backgroundColor: '#F3F4F6',
  },
  modalCancelBtnText: {
    color: '#4B5563',
    fontWeight: '700',
  },
  modalConfirmRejectBtn: {
    backgroundColor: '#DC2626',
  },
  modalConfirmRejectText: {
    color: '#FFFFFF',
    fontWeight: '800',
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
  offerBuyerSub: {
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
  offerActionBtnsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: SPACING.xs,
  },
  acceptOfferBtn: {
    flex: 2,
    backgroundColor: COLORS.deepGreen,
    borderRadius: RADIUS.sm,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptOfferBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  counterOfferBtn: {
    flex: 1.2,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: RADIUS.sm,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterOfferBtnText: {
    color: '#92400E',
    fontWeight: '700',
    fontSize: 12,
  },
  rejectOfferBtn: {
    flex: 1,
    backgroundColor: '#FEE2E2',
    borderRadius: RADIUS.sm,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectOfferBtnText: {
    color: '#B91C1C',
    fontWeight: '700',
    fontSize: 12,
  },
});
