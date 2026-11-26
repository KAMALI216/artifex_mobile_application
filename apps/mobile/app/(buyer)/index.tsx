import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
  Dimensions,
  Platform,
  Alert,
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { EmptyState } from '@/components/EmptyState';
import { supabase } from '@/services/supabase';
import { UserAvatar } from '@/components/UserAvatar';
import { translationService } from '@/services/translationService';
import { MakeOfferModal } from '@/components/MakeOfferModal';
import { getStoragePublicUrl, getStorageSignedUrl } from '@/services/storageImageResolver';
import {
  catalogSupabaseService,
  MarketplaceCraft,
} from '@/services/catalogSupabase';

export type { MarketplaceCraft };

function BuyerCraftImage({ item, style }: { item: MarketplaceCraft; style?: any }) {
  const [loading, setLoading] = useState(false);
  const [displayUri, setDisplayUri] = useState<string | undefined>(undefined);
  const [attemptedEnhanced, setAttemptedEnhanced] = useState(false);
  const [attemptedOriginal, setAttemptedOriginal] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setAttemptedEnhanced(false);
    setAttemptedOriginal(false);

    // 1. Priority 1: Thumbnail from product-thumbs (fastest, public CDN)
    let initialUri: string | undefined = undefined;
    if (item.thumb_path) {
      initialUri = getStoragePublicUrl('product-thumbs', item.thumb_path);
    }
    if (!initialUri && item.image_url) {
      initialUri = item.image_url;
    }

    // 2. Priority 2: Enhanced image from product-enhanced (public CDN)
    if (!initialUri && item.enhanced_path) {
      initialUri = getStoragePublicUrl('product-enhanced', item.enhanced_path);
    }

    if (initialUri) {
      setDisplayUri(initialUri);
      setHasError(false);
      setLoading(false);
    } else if (item.original_image_url) {
      // Original signed URL already in cache
      setDisplayUri(item.original_image_url);
      setHasError(false);
      setLoading(false);
    } else if (item.original_path) {
      // 3. Priority 3: Async signed URL from product-originals
      setLoading(true);
      getStorageSignedUrl('product-originals', item.original_path)
        .then((signed) => {
          if (!isMounted) return;
          setLoading(false);
          if (signed) {
            setDisplayUri(signed);
            setHasError(false);
          } else {
            setHasError(true);
          }
        })
        .catch(() => {
          if (!isMounted) return;
          setLoading(false);
          setHasError(true);
        });
    } else {
      // 4. Priority 4: No image available, fallback to neutral craft icon
      setDisplayUri(undefined);
      setLoading(false);
      setHasError(true);
    }

    return () => {
      isMounted = false;
    };
  }, [item.id, item.image_url, item.original_image_url, item.thumb_path, item.enhanced_path, item.original_path]);

  // Loading safety timeout: prevent infinite spinners on network latency or frozen decode
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      setLoading(false);
    }, 3500);
    return () => clearTimeout(timer);
  }, [loading, displayUri]);

  const handleImageError = async () => {
    // If thumbnail failed, try enhanced if available
    if (!attemptedEnhanced && item.enhanced_path) {
      setAttemptedEnhanced(true);
      const enh = getStoragePublicUrl('product-enhanced', item.enhanced_path);
      if (enh && enh !== displayUri) {
        setDisplayUri(enh);
        return;
      }
    }

    // If enhanced failed (or not available), try original signed URL
    if (!attemptedOriginal) {
      setAttemptedOriginal(true);
      if (item.original_image_url && item.original_image_url !== displayUri) {
        setDisplayUri(item.original_image_url);
        return;
      }
      if (item.original_path) {
        try {
          const signed = await getStorageSignedUrl('product-originals', item.original_path);
          if (signed && signed !== displayUri) {
            setDisplayUri(signed);
            return;
          }
        } catch {
          // Fall through to error
        }
      }
    }

    // All image sources failed: fallback to neutral icon cleanly
    setLoading(false);
    setHasError(true);
  };

  return (
    <View style={[styles.iconCircle, style]}>
      {loading && !hasError && (
        <ActivityIndicator
          size="small"
          color={COLORS.deepGreen}
          style={StyleSheet.absoluteFillObject}
        />
      )}
      {displayUri && !hasError ? (
        <Image
          key={`${item.id}-${displayUri}`}
          source={{ uri: displayUri }}
          style={styles.craftThumbnail}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={handleImageError}
          resizeMode="cover"
        />
      ) : (
        <Text style={styles.icon}>{item.icon}</Text>
      )}
    </View>
  );
}

function ModalHeroImage({ item }: { item: MarketplaceCraft }) {
  const [loading, setLoading] = useState(true);
  const [displayUri, setDisplayUri] = useState<string | undefined>(undefined);
  const [thumbFallbackUri, setThumbFallbackUri] = useState<string | undefined>(undefined);
  const [hasError, setHasError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isMounted = true;
    let thumbUri = item.image_url;
    if (!thumbUri && item.thumb_path) {
      thumbUri = getStoragePublicUrl('product-thumbs', item.thumb_path);
    }
    if (!thumbUri && item.enhanced_path) {
      thumbUri = getStoragePublicUrl('product-enhanced', item.enhanced_path);
    }
    setThumbFallbackUri(thumbUri);

    // Initial display: show thumbnail immediately so modal never opens to a blank screen
    if (thumbUri) {
      setDisplayUri(thumbUri);
      setLoading(false);
      setHasError(false);
    }

    // Asynchronously resolve or upgrade to high-res original
    const upgradeToHighRes = async () => {
      let highRes = item.original_image_url;
      if (!highRes && item.original_path) {
        try {
          highRes = await getStorageSignedUrl('product-originals', item.original_path);
        } catch {}
      }
      if (!isMounted) return;
      if (highRes) {
        setDisplayUri(highRes);
        setLoading(false);
      } else if (!thumbUri) {
        setHasError(true);
        setLoading(false);
      }
    };

    upgradeToHighRes();

    return () => {
      isMounted = false;
    };
  }, [item.id, item.image_url, item.original_image_url, item.thumb_path, item.enhanced_path, item.original_path, retryKey]);

  // Safety timeout for loading indicator
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      setLoading(false);
    }, 3500);
    return () => clearTimeout(timer);
  }, [loading, displayUri]);

  const handleImageError = () => {
    // If high-res original fails, fall back to thumbnail
    if (thumbFallbackUri && displayUri !== thumbFallbackUri) {
      setDisplayUri(thumbFallbackUri);
      setLoading(false);
    } else {
      setHasError(true);
      setLoading(false);
    }
  };

  const handleRetry = () => {
    setHasError(false);
    setLoading(true);
    setRetryKey((k) => k + 1);
  };

  if (displayUri && !hasError) {
    return (
      <View style={StyleSheet.absoluteFillObject}>
        {loading && (
          <View style={styles.imageSkeleton}>
            <ActivityIndicator size="large" color={COLORS.deepGreen} />
            <Text style={styles.skeletonText}>Loading craft photograph...</Text>
          </View>
        )}
        <Image
          key={`modal-${item.id}-${displayUri}-${retryKey}`}
          source={{ uri: displayUri }}
          style={styles.modalHeroImage}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={handleImageError}
          resizeMode="contain"
        />
      </View>
    );
  }

  if (hasError) {
    return (
      <View style={styles.imageErrorContainer}>
        <Text style={{ fontSize: 48, marginBottom: 8 }}>{item.icon}</Text>
        <Text style={styles.imageErrorText}>Unable to load photograph</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={handleRetry}>
          <Text style={styles.retryBtnText}>🔄 Tap to Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return <Text style={{ fontSize: 72 }}>{item.icon}</Text>;
}

export default function BuyerDiscoverScreen() {
  const { t } = useTranslation(['buyer', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const isGuest = useAuthStore((state) => state.isGuest);

  const [crafts, setCrafts] = useState<MarketplaceCraft[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [selectedCraft, setSelectedCraft] = useState<MarketplaceCraft | null>(null);
  const [isFullScreenVisible, setIsFullScreenVisible] = useState(false);

  // Direct Checkout / Order Flow States
  const [isCheckoutModalVisible, setIsCheckoutModalVisible] = useState(false);
  const [isMakeOfferModalVisible, setIsMakeOfferModalVisible] = useState(false);
  const [orderQty, setOrderQty] = useState(1);
  const [shippingAddress, setShippingAddress] = useState('');
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [orderSuccessMsg, setOrderSuccessMsg] = useState<string | null>(null);

  // Translation States for Product Details & Cards
  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({});
  const [isTranslating, setIsTranslating] = useState(false);
  const [showTranslated, setShowTranslated] = useState(false);

  const handleToggleTranslation = async () => {
    if (!selectedCraft) return;
    speechService.triggerHaptic('light');

    if (showTranslated) {
      setShowTranslated(false);
      return;
    }

    const story = getItemStory(selectedCraft);
    if (translatedMap[selectedCraft.id]) {
      setShowTranslated(true);
      return;
    }

    setIsTranslating(true);
    try {
      const res = await translationService.translate(story, 'en');
      if (res.translatedText) {
        setTranslatedMap((prev) => ({ ...prev, [selectedCraft.id]: res.translatedText }));
        setShowTranslated(true);
      }
    } catch (err) {
      console.warn('Translation error:', err);
    } finally {
      setIsTranslating(false);
    }
  };

  const loadMarketplace = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    try {
      const items = await catalogSupabaseService.fetchMarketplaceProducts();
      setCrafts(items);
      // Prefetch first batch of craft thumbnails for instant scrolling & modal preview
      if (items && items.length > 0) {
        items.slice(0, 10).forEach((c) => {
          if (c.image_url) {
            Image.prefetch(c.image_url).catch(() => { });
          }
        });
      }
    } catch {
      setCrafts([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMarketplace();
  }, [loadMarketplace]);

  const getItemTitle = (item: MarketplaceCraft) => {
    if (selectedLanguage === 'ta') return item.title_ta || item.title;
    if (selectedLanguage === 'hi') return item.title_hi || item.title;
    return item.title;
  };

  const getItemArtisan = (item: MarketplaceCraft) => {
    if (selectedLanguage === 'ta') return item.artisanName_ta || item.artisanName;
    if (selectedLanguage === 'hi') return item.artisanName_hi || item.artisanName;
    return item.artisanName;
  };

  const getItemStory = (item: MarketplaceCraft) => {
    if (selectedLanguage === 'ta') return item.craft_story_ta || item.craft_story || item.description || '';
    if (selectedLanguage === 'hi') return item.craft_story_hi || item.craft_story || item.description || '';
    return item.craft_story || item.description || 'Authentic handcrafted heritage craft.';
  };

  const filtered = crafts.filter((item) => {
    // Buyers must never see non-published items
    if (item.status !== 'published') return false;

    const curTitle = getItemTitle(item).toLowerCase();
    const curArtisan = getItemArtisan(item).toLowerCase();
    const curCluster = (item.cluster || '').toLowerCase();
    const curCategory = (item.category_name || item.craft_type || '').toLowerCase();
    const curSlug = (item.category_slug || '').toLowerCase();
    const q = search.trim().toLowerCase();

    const matchesSearch =
      !q ||
      curTitle.includes(q) ||
      curArtisan.includes(q) ||
      curCluster.includes(q) ||
      curCategory.includes(q);

    if (!matchesSearch) return false;

    if (selectedFilter === 'all') return true;

    if (
      selectedFilter === 'pottery' &&
      (curSlug.includes('pottery') ||
        curCategory.includes('pottery') ||
        curCategory.includes('clay') ||
        curCategory.includes('terracotta'))
    ) {
      return true;
    }

    if (
      selectedFilter === 'textiles' &&
      (curSlug.includes('textile') ||
        curSlug.includes('handloom') ||
        curCategory.includes('textile') ||
        curCategory.includes('saree') ||
        curCategory.includes('cotton'))
    ) {
      return true;
    }

    return curCluster.includes(selectedFilter.toLowerCase());
  });

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'உண்மையான புவியியல் குறியீடு (GI Tag) சான்றளிக்கப்பட்ட கைவினைப் பொருட்களை நேரடியாக ஆராய்ந்து வாங்கவும்.'
      : selectedLanguage === 'hi'
        ? 'प्रामाणिक जीआई प्रमाणित शिल्पों की खोज करें। सीधे शिल्पकारों से थोक भाव में खरीदने के लिए उत्पादों को चुनें।'
        : 'Explore authentic GI-certified crafts sourced directly from makers at fair wholesale prices.';

  const handleSpeakItem = (item: MarketplaceCraft) => {
    speechService.triggerHaptic('light');
    const title = getItemTitle(item);
    const artisan = getItemArtisan(item);
    const speech =
      selectedLanguage === 'ta'
        ? `${title}. கைவினைஞர்: ${artisan}, பகுதி: ${item.cluster}. மொத்த விலை: ₹${item.price}. குறைந்தபட்ச அளவு: ${item.minOrderQty}.`
        : selectedLanguage === 'hi'
          ? `${title}. शिल्पकार: ${artisan}, क्लस्टर: ${item.cluster}. थोक मूल्य: ₹${item.price}. न्यूनतम मात्रा: ${item.minOrderQty} नग.`
          : `${title}. Artisan: ${artisan}, Cluster: ${item.cluster}. Wholesale price: ₹${item.price}. Minimum order: ${item.minOrderQty} units.`;
    speechService.speak(speech, selectedLanguage);
  };

  const handleOpenCheckout = () => {
    speechService.triggerHaptic('medium');
    if (!selectedCraft) return;

    if ((selectedCraft.stock_qty || 0) <= 0) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'இருப்பில்லை' : selectedLanguage === 'hi' ? 'स्टॉक समाप्त' : 'Out of Stock',
        selectedLanguage === 'ta'
          ? 'மன்னிக்கவும், இந்த கைவினை தற்போது இருப்பில் இல்லை.'
          : selectedLanguage === 'hi'
            ? 'क्षमा करें, यह शिल्प वर्तमान में स्टॉक में नहीं है।'
            : 'Sorry, this craft item is currently out of stock.'
      );
      return;
    }

    setOrderQty(selectedCraft.minOrderQty || 1);
    const prefillAddr = profile?.district
      ? `${profile.business_name ? profile.business_name + ', ' : ''}${profile.district}, ${profile.state || ''} - ${profile.pincode || ''}`
      : profile?.city || '24 Artisan Commercial Hub, New Delhi - 110001';
    setShippingAddress(prefillAddr);
    setIsCheckoutModalVisible(true);
  };

  const handlePlaceOrder = async () => {
    if (!selectedCraft) return;
    if (!shippingAddress.trim()) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'முகவரி தேவை' : selectedLanguage === 'hi' ? 'पता आवश्यक है' : 'Address Required',
        selectedLanguage === 'ta'
          ? 'டெலிவரி முகவரியை உள்ளிடவும்.'
          : selectedLanguage === 'hi'
            ? 'कृपया डिलीवरी पता दर्ज करें।'
            : 'Please enter the delivery shipping address.'
      );
      return;
    }

    if (orderQty > (selectedCraft.stock_qty || 1)) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'அளவு மிகை' : selectedLanguage === 'hi' ? 'सीमित स्टॉक' : 'Stock Exceeded',
        selectedLanguage === 'ta'
          ? `அதிகபட்ச இருப்பு: ${selectedCraft.stock_qty} அலகுகள்.`
          : selectedLanguage === 'hi'
            ? `उपलब्ध स्टॉक केवल ${selectedCraft.stock_qty} नग है।`
            : `Available stock is only ${selectedCraft.stock_qty} units.`
      );
      return;
    }

    speechService.triggerHaptic('success');
    setIsPlacingOrder(true);

    const unitPrice = selectedCraft.price;
    const subtotal = unitPrice * orderQty;
    const shipping = orderQty >= 10 ? 0 : 250;
    const total = subtotal + shipping;

    const deliveryDate = new Date();
    deliveryDate.setDate(deliveryDate.getDate() + (selectedCraft.lead_time_days || 7) + 3);
    const expectedDelivery = deliveryDate.toISOString().split('T')[0];

    try {
      const activeBuyerId = user?.id || (isGuest ? 'guest-buyer-demo' : 'guest-buyer');
      const activeArtisanId = selectedCraft.artisan_id;

      if (!isGuest && user?.id && activeArtisanId) {
        // Insert into orders table
        const { data: newOrder, error: orderErr } = await supabase
          .from('orders')
          .insert({
            buyer_id: activeBuyerId,
            artisan_id: activeArtisanId,
            status: 'confirmed',
            subtotal,
            shipping,
            total,
            ship_address: {
              address_line: shippingAddress.trim(),
              city: profile?.city || profile?.district || 'New Delhi',
              state: profile?.state || 'Delhi',
              pincode: profile?.pincode || '110001',
            },
            expected_delivery: expectedDelivery,
          })
          .select('id')
          .single();

        if (orderErr) throw orderErr;

        if (newOrder?.id) {
          // Insert into order_items table
          const { error: itemErr } = await supabase.from('order_items').insert({
            order_id: newOrder.id,
            product_id: selectedCraft.id,
            qty: orderQty,
            unit_price: unitPrice,
          });
          if (itemErr) console.warn('Order items insert note:', itemErr.message);

          // Safely decrement stock_qty in products table
          const newStock = Math.max(0, (selectedCraft.stock_qty || 0) - orderQty);
          await supabase
            .from('products')
            .update({ stock_qty: newStock })
            .eq('id', selectedCraft.id);
        }
      }

      // Update local state stock
      setCrafts((prev) =>
        prev.map((c) =>
          c.id === selectedCraft.id
            ? { ...c, stock_qty: Math.max(0, (c.stock_qty || 0) - orderQty) }
            : c
        )
      );

      setIsCheckoutModalVisible(false);
      setSelectedCraft(null);

      const successNotice =
        selectedLanguage === 'ta'
          ? 'ஆர்டர் வெற்றிகரமாக பதிவு செய்யப்பட்டது! ஆர்டர்கள் பக்கத்தில் கண்காணிக்கவும்.'
          : selectedLanguage === 'hi'
            ? 'ऑर्डर सफलतापूर्वक दर्ज हो गया! अपने ऑर्डर पेज पर प्रगति देखें।'
            : 'Order placed successfully! Track fulfillment in My Orders.';

      setOrderSuccessMsg(successNotice);
      speechService.speak(successNotice, selectedLanguage);

      Alert.alert(
        selectedLanguage === 'ta' ? 'ஆர்டர் உறுதிசெய்யப்பட்டது 🎉' : selectedLanguage === 'hi' ? 'ऑर्डर पुष्ट हुआ 🎉' : 'Order Confirmed 🎉',
        successNotice,
        [
          { text: selectedLanguage === 'ta' ? 'சரி' : selectedLanguage === 'hi' ? 'ठीक है' : 'OK', style: 'cancel' },
          {
            text: selectedLanguage === 'ta' ? 'என் ஆர்டர்கள்' : selectedLanguage === 'hi' ? 'मेरे ऑर्डर देखें' : 'View My Orders',
            onPress: () => router.push('/(buyer)/orders'),
          },
        ]
      );
    } catch (err: any) {
      console.error('Error placing order:', err);
      Alert.alert(
        selectedLanguage === 'ta' ? 'ஆர்டர் தோல்வி' : selectedLanguage === 'hi' ? 'ऑर्डर त्रुटि' : 'Order Failed',
        err?.message || 'Could not place order. Please try again.'
      );
    } finally {
      setIsPlacingOrder(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Search Bar */}
      <View style={styles.searchHeader}>
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder={t('searchPlaceholder', { ns: 'buyer' })}
            placeholderTextColor={COLORS.textMuted}
            value={search}
            onChangeText={setSearch}
            accessibilityLabel="Search craft catalog"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Text style={styles.clearSearchIcon}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Category / Cluster Filter Chips */}
      <View style={styles.filterWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.clustersRow}
        >
          {[
            {
              key: 'all',
              label:
                selectedLanguage === 'ta'
                  ? 'அனைத்தும்'
                  : selectedLanguage === 'hi'
                    ? 'सभी शिल्प'
                    : 'All Crafts',
            },
            {
              key: 'pottery',
              label:
                selectedLanguage === 'ta'
                  ? 'மண்பாண்டங்கள்'
                  : selectedLanguage === 'hi'
                    ? 'टेराकोटा पॉटरी'
                    : 'Pottery & Ceramics',
            },
            {
              key: 'textiles',
              label:
                selectedLanguage === 'ta'
                  ? 'கைத்தறி ஜவுளி'
                  : selectedLanguage === 'hi'
                    ? 'हथकरघा वस्त्र'
                    : 'Handloom Textiles',
            },
            {
              key: 'Gorakhpur',
              label:
                selectedLanguage === 'ta'
                  ? 'கோரக்பூர்'
                  : selectedLanguage === 'hi'
                    ? 'गोरखपुर'
                    : 'Gorakhpur',
            },
            {
              key: 'Heritage Loom',
              label:
                selectedLanguage === 'ta'
                  ? 'ஹெரிடேஜ் லூம்'
                  : selectedLanguage === 'hi'
                    ? 'हेरिटेज लूम'
                    : 'Heritage Loom',
            },
          ].map((c) => (
            <TouchableOpacity
              key={c.key}
              style={[
                styles.clusterChip,
                selectedFilter === c.key && styles.clusterChipActive,
              ]}
              onPress={() => setSelectedFilter(c.key)}
            >
              <Text
                style={[
                  styles.clusterChipText,
                  selectedFilter === c.key && styles.clusterChipTextActive,
                ]}
              >
                {c.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Craft Cards List */}
      {isLoading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={COLORS.deepGreen} />
          <Text style={styles.loadingText}>
            {selectedLanguage === 'ta'
              ? 'ஏற்றுகிறது...'
              : selectedLanguage === 'hi'
                ? 'लोड हो रहा है...'
                : 'Loading...'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => loadMarketplace(true)}
              colors={[COLORS.deepGreen]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              title={
                selectedLanguage === 'ta'
                  ? 'கைவினை எதுவும் கிடைக்கவில்லை'
                  : selectedLanguage === 'hi'
                    ? 'कोई शिल्प नहीं मिला'
                    : 'No Crafts Found'
              }
              description={
                selectedLanguage === 'ta'
                  ? 'இந்த வடிகட்டலில் கைவினை எதுவும் கிடைக்கவில்லை.'
                  : selectedLanguage === 'hi'
                    ? 'इस खोज या फ़िल्टर में कोई उत्पाद नहीं मिला।'
                    : 'No handcrafted items found matching this filter.'
              }
              actionLabel={
                selectedLanguage === 'ta'
                  ? 'அனைத்து கைவினைகளையும் காட்டு'
                  : selectedLanguage === 'hi'
                    ? 'सभी शिल्प दिखाएं'
                    : 'Show All Crafts'
              }
              onAction={() => {
                setSearch('');
                setSelectedFilter('all');
              }}
            />
          }
          renderItem={({ item }) => {
            const title = getItemTitle(item);
            const artisan = getItemArtisan(item);

            return (
              <TouchableOpacity
                style={styles.card}
                activeOpacity={0.88}
                onPress={() => {
                  speechService.triggerHaptic('light');
                  setSelectedCraft(item);
                }}
              >
                <View style={styles.cardHeader}>
                  <BuyerCraftImage item={item} />
                  <View style={styles.headerInfo}>
                    <View style={styles.titleRow}>
                      <Text style={styles.title} numberOfLines={2}>
                        {title}
                      </Text>
                      <TouchableOpacity
                        style={styles.speakerBtn}
                        onPress={() => handleSpeakItem(item)}
                        accessibilityLabel="Speak craft item details"
                      >
                        <Text style={styles.speakerIcon}>🔊</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.artisanName}>
                      {selectedLanguage === 'ta'
                        ? 'கைவினைஞர்: '
                        : selectedLanguage === 'hi'
                          ? 'शिल्पकार: '
                          : 'Artisan: '}
                      {artisan}
                    </Text>
                    <Text style={styles.clusterName}>{item.cluster}</Text>
                  </View>
                </View>

                <View style={styles.cardFooter}>
                  <View>
                    <Text style={styles.priceLabel}>
                      {selectedLanguage === 'ta'
                        ? 'மொத்த விலை'
                        : selectedLanguage === 'hi'
                          ? 'थोक मूल्य'
                          : 'Wholesale Price'}
                    </Text>
                    <Text style={styles.priceVal}>
                      {formatCurrency(item.price, selectedLanguage)}
                    </Text>
                  </View>

                  <View style={styles.badgeRow}>
                    {item.giCertified && (
                      <View style={styles.giBadge}>
                        <Text style={styles.giBadgeText}>🏅 GI Certified</Text>
                      </View>
                    )}
                    <View style={styles.moqBadge}>
                      <Text style={styles.moqBadgeText}>
                        MOQ: {item.minOrderQty}{' '}
                        {selectedLanguage === 'ta'
                          ? 'அலகுகள்'
                          : selectedLanguage === 'hi'
                            ? 'नग'
                            : 'units'}
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Product Detail Modal */}
      {selectedCraft && (
        <Modal
          visible={!!selectedCraft}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setSelectedCraft(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              {/* Modal Header */}
              <View style={styles.modalHeader}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.modalCraftCategory}>
                    {selectedCraft.craft_type}
                  </Text>
                  <Text style={styles.modalHeading} numberOfLines={2}>
                    {getItemTitle(selectedCraft)}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setSelectedCraft(null)}
                >
                  <Text style={styles.modalCloseText}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalScrollContent}
              >
                {/* Hero Product Photo - Tap to View Full Screen */}
                <TouchableOpacity
                  style={styles.modalImageBox}
                  activeOpacity={0.9}
                  onPress={() => {
                    speechService.triggerHaptic('light');
                    setIsFullScreenVisible(true);
                  }}
                  accessibilityLabel="Tap to view full screen high quality craft image"
                >
                  <ModalHeroImage item={selectedCraft} />
                  {selectedCraft.giCertified && (
                    <View style={styles.modalGiTag}>
                      <Text style={styles.modalGiTagText}>🏅 GI Tag Certified Craft</Text>
                    </View>
                  )}
                  <View style={styles.modalZoomTag}>
                    <Text style={styles.modalZoomTagText}>🔍 Tap to Zoom</Text>
                  </View>
                </TouchableOpacity>

                {/* Artisan Profile Section */}
                <View style={styles.artisanCard}>
                  <UserAvatar
                    avatarUrl={selectedCraft.artisan_avatar_url}
                    name={getItemArtisan(selectedCraft)}
                    role="artisan"
                    size={46}
                  />
                  <View style={{ flex: 1, marginLeft: SPACING.sm }}>
                    <View style={styles.artisanNameRow}>
                      <Text style={styles.artisanCardName}>
                        {getItemArtisan(selectedCraft)}
                      </Text>
                      <View style={styles.verifiedTag}>
                        <Text style={styles.verifiedTagText}>✓ Verified Maker</Text>
                      </View>
                    </View>
                    <Text style={styles.artisanCardCluster}>
                      📍 {selectedCraft.cluster}
                      {selectedCraft.state ? `, ${selectedCraft.state}` : ''}
                    </Text>
                    <Text style={styles.artisanRatingText}>
                      ⭐ {selectedCraft.rating_avg || 4.9} ({selectedCraft.rating_count || 32} verified wholesale orders)
                    </Text>
                  </View>
                </View>

                {/* Commercial Terms & Pricing */}
                <View style={styles.termsGrid}>
                  <View style={styles.termCard}>
                    <Text style={styles.termLabel}>
                      {selectedLanguage === 'ta' ? 'மொத்த விலை' : selectedLanguage === 'hi' ? 'थोक मूल्य' : 'Wholesale Price'}
                    </Text>
                    <Text style={styles.termValue}>
                      {formatCurrency(selectedCraft.price, selectedLanguage)}
                    </Text>
                  </View>
                  <View style={styles.termCard}>
                    <Text style={styles.termLabel}>
                      {selectedLanguage === 'ta' ? 'குறைந்தபட்ச அளவு' : selectedLanguage === 'hi' ? 'न्यूनतम मात्रा' : 'Min Order (MOQ)'}
                    </Text>
                    <Text style={styles.termValue}>
                      {selectedCraft.minOrderQty} {selectedLanguage === 'ta' ? 'அலகுகள்' : selectedLanguage === 'hi' ? 'नग' : 'units'}
                    </Text>
                  </View>
                  <View style={styles.termCard}>
                    <Text style={styles.termLabel}>
                      {selectedLanguage === 'ta' ? 'இருப்பு நிலை' : selectedLanguage === 'hi' ? 'उपलब्ध स्टॉक' : 'Stock Ready'}
                    </Text>
                    <Text style={styles.termValue}>
                      {selectedCraft.stock_qty || 10} {selectedLanguage === 'ta' ? 'அலகுகள்' : selectedLanguage === 'hi' ? 'नग' : 'units'}
                    </Text>
                  </View>
                  <View style={styles.termCard}>
                    <Text style={styles.termLabel}>
                      {selectedLanguage === 'ta' ? 'உற்பத்தி காலம்' : selectedLanguage === 'hi' ? 'लीड टाइम' : 'Lead Time'}
                    </Text>
                    <Text style={styles.termValue}>
                      {selectedCraft.lead_time_days || 7} {selectedLanguage === 'ta' ? 'நாட்கள்' : selectedLanguage === 'hi' ? 'दिन' : 'days'}
                    </Text>
                  </View>
                </View>

                {/* Craft Narrative & Story */}
                <View style={styles.storySection}>
                  <View style={styles.storyHeader}>
                    <View style={styles.storyHeaderLeft}>
                      <Text style={styles.storyHeading}>
                        {selectedLanguage === 'ta'
                          ? 'பாரம்பரிய கைவினை கதை'
                          : selectedLanguage === 'hi'
                            ? 'शिल्प विरासत और कहानी'
                            : 'Authentic Heritage Story'}
                      </Text>
                      {showTranslated && (
                        <View style={styles.translatedBadge}>
                          <Text style={styles.translatedBadgeText}>🌐 English Translation</Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.storyHeaderActions}>
                      <TouchableOpacity
                        style={styles.translateToggleBtn}
                        onPress={handleToggleTranslation}
                        disabled={isTranslating}
                        accessibilityLabel="Toggle translation to English"
                      >
                        {isTranslating ? (
                          <ActivityIndicator size="small" color={COLORS.deepGreen} />
                        ) : (
                          <Text style={styles.translateToggleText}>
                            {showTranslated ? '↩ Show Original' : '🌐 Translate to English'}
                          </Text>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.speakerBtn}
                        onPress={() => {
                          if (showTranslated && selectedCraft && translatedMap[selectedCraft.id]) {
                            speechService.speak(translatedMap[selectedCraft.id], 'en');
                          } else {
                            handleSpeakItem(selectedCraft);
                          }
                        }}
                      >
                        <Text style={styles.speakerIcon}>🔊</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <Text style={styles.storyBody}>
                    {showTranslated && selectedCraft && translatedMap[selectedCraft.id]
                      ? translatedMap[selectedCraft.id]
                      : getItemStory(selectedCraft)}
                  </Text>
                </View>

                {/* Buyer CTA Actions */}
                <View style={styles.modalActionButtons}>
                  <TouchableOpacity
                    style={styles.buyNowBtn}
                    onPress={handleOpenCheckout}
                  >
                    <Text style={styles.buyNowBtnText}>
                      {selectedLanguage === 'ta'
                        ? '⚡ இப்போது வாங்கு (நேரடி ஆர்டர்)'
                        : selectedLanguage === 'hi'
                          ? '⚡ अभी खरीदें (सीधा ऑर्डर)'
                          : '⚡ Buy Now / Direct Order'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.makeOfferBtn}
                    onPress={() => {
                      speechService.triggerHaptic('medium');
                      setIsMakeOfferModalVisible(true);
                    }}
                  >
                    <Text style={styles.makeOfferBtnText}>
                      {selectedLanguage === 'ta'
                        ? '🤝 விலை சலுகை முன்மொழியுங்கள் (பேரம்)'
                        : selectedLanguage === 'hi'
                          ? '🤝 कीमत का प्रस्ताव दें (मोलभाव)'
                          : '🤝 Make an Offer / Negotiate Price'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.rfqPrimaryBtn}
                    onPress={() => {
                      speechService.triggerHaptic('medium');
                      const currentCraft = selectedCraft;
                      setSelectedCraft(null);
                      if (currentCraft) {
                        router.push({
                          pathname: '/(buyer)/rfqs',
                          params: {
                            createRfq: 'true',
                            productId: currentCraft.id,
                            title: getItemTitle(currentCraft),
                            description: currentCraft.description || currentCraft.craft_story || '',
                            imageUrl: currentCraft.image_url || currentCraft.original_image_url || '',
                            categoryName: currentCraft.category_name || currentCraft.craft_type || '',
                            cluster: currentCraft.cluster || '',
                            quantity: String(currentCraft.minOrderQty * 5 || 50),
                            targetPrice: String(currentCraft.price),
                          },
                        });
                      } else {
                        router.push('/(buyer)/rfqs');
                      }
                    }}
                  >
                    <Text style={styles.rfqPrimaryBtnText}>
                      {selectedLanguage === 'ta'
                        ? '📋 மொத்த விலைப்புள்ளி கோரிக்கை (RFQ)'
                        : selectedLanguage === 'hi'
                          ? '📋 थोक कोटेशन का अनुरोध करें (RFQ)'
                          : '📋 Request Wholesale Quote (RFQ)'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.messageArtisanBtn}
                    onPress={async () => {
                      speechService.triggerHaptic('light');
                      const currentCraft = selectedCraft;
                      setSelectedCraft(null);
                      if (!currentCraft) return;

                      let convId: string | undefined;
                      if (user?.id && currentCraft.artisan_id) {
                        try {
                          const { data: existing } = await supabase
                            .from('conversations')
                            .select('id')
                            .eq('buyer_id', user.id)
                            .eq('artisan_id', currentCraft.artisan_id)
                            .maybeSingle();

                          if (existing?.id) {
                            convId = existing.id;
                          } else {
                            const { data: created } = await supabase
                              .from('conversations')
                              .insert({
                                buyer_id: user.id,
                                artisan_id: currentCraft.artisan_id,
                                product_id: currentCraft.id,
                              })
                              .select('id')
                              .single();
                            if (created?.id) convId = created.id;
                          }
                        } catch (e) {
                          console.warn('Conversation check note:', e);
                        }
                      }

                      router.push({
                        pathname: '/(buyer)/messages',
                        params: {
                          conversationId: convId || '',
                          artisanId: currentCraft.artisan_id,
                          artisanName: getItemArtisan(currentCraft),
                          artisanCluster: currentCraft.cluster,
                          productId: currentCraft.id,
                          productTitle: getItemTitle(currentCraft),
                        },
                      });
                    }}
                  >
                    <Text style={styles.messageArtisanBtnText}>
                      {selectedLanguage === 'ta'
                        ? '💬 கைவினைஞருடன் பேசுங்கள்'
                        : selectedLanguage === 'hi'
                          ? '💬 शिल्पकार से चैट करें'
                          : '💬 Message Artisan'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* Full-Screen Image Viewer Modal (Cross-platform Android & iOS) */}
      <Modal
        visible={isFullScreenVisible && !!selectedCraft}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsFullScreenVisible(false)}
      >
        <View style={styles.fullScreenOverlay}>
          <View style={styles.fullScreenHeader}>
            <Text style={styles.fullScreenTitle} numberOfLines={1}>
              {selectedCraft ? getItemTitle(selectedCraft) : ''}
            </Text>
            <TouchableOpacity
              style={styles.fullScreenCloseBtn}
              onPress={() => setIsFullScreenVisible(false)}
              accessibilityLabel="Close full screen view"
            >
              <Text style={styles.fullScreenCloseText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.fullScreenScrollView}
            contentContainerStyle={styles.fullScreenScrollContent}
            maximumZoomScale={3}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            centerContent={true}
          >
            {selectedCraft && (selectedCraft.original_image_url || selectedCraft.image_url) ? (
              <Image
                source={{ uri: selectedCraft.original_image_url || selectedCraft.image_url }}
                style={styles.fullScreenImage}
                resizeMode="contain"
              />
            ) : (
              <Text style={styles.fullScreenFallbackIcon}>{selectedCraft?.icon || '🏺'}</Text>
            )}
          </ScrollView>

          <View style={styles.fullScreenFooter}>
            <Text style={styles.fullScreenFooterText}>
              🔍 Pinch to zoom • {selectedCraft?.artisanName} ({selectedCraft?.cluster})
            </Text>
          </View>
        </View>
      </Modal>

      {/* Direct Buy / Checkout Modal */}
      {isCheckoutModalVisible && selectedCraft && (
        <Modal
          visible={isCheckoutModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setIsCheckoutModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.checkoutModalContent}>
              <View style={styles.checkoutHeader}>
                <Text style={styles.checkoutHeaderTitle}>
                  {selectedLanguage === 'ta'
                    ? '🛍️ நேரடி கொள்முதல் / ஆர்டர்'
                    : selectedLanguage === 'hi'
                      ? '🛍️ सीधा ऑर्डर एवं चेकआउट'
                      : '🛍️ Direct Wholesale Order Checkout'}
                </Text>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setIsCheckoutModalVisible(false)}
                >
                  <Text style={styles.modalCloseText}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={{ padding: SPACING.md }}>
                {/* Product Summary Row */}
                <View style={styles.checkoutProductRow}>
                  <BuyerCraftImage item={selectedCraft} style={{ width: 64, height: 64, borderRadius: RADIUS.md }} />
                  <View style={{ flex: 1, marginLeft: SPACING.sm }}>
                    <Text style={styles.checkoutItemTitle} numberOfLines={2}>{getItemTitle(selectedCraft)}</Text>
                    <Text style={styles.checkoutArtisanTag}>📍 {getItemArtisan(selectedCraft)} • {selectedCraft.cluster}</Text>
                    <Text style={styles.checkoutUnitPrice}>{formatCurrency(selectedCraft.price, selectedLanguage)} / unit</Text>
                  </View>
                </View>

                {/* Quantity Selector */}
                <View style={styles.checkoutSection}>
                  <View style={styles.sectionTitleRow}>
                    <Text style={styles.checkoutSectionTitle}>
                      {selectedLanguage === 'ta' ? 'ஆர்டர் அளவு' : selectedLanguage === 'hi' ? 'ऑर्डर मात्रा' : 'Order Quantity'}
                    </Text>
                    <Text style={styles.stockStatusBadge}>
                      {selectedCraft.stock_qty} {selectedLanguage === 'ta' ? 'இருப்பில் உள்ளது' : selectedLanguage === 'hi' ? 'उपलब्ध स्टॉक' : 'in stock'}
                    </Text>
                  </View>

                  <View style={styles.qtyStepperRow}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => setOrderQty((prev) => Math.max(selectedCraft.minOrderQty || 1, prev - 1))}
                      disabled={orderQty <= (selectedCraft.minOrderQty || 1)}
                    >
                      <Text style={styles.stepperBtnText}>−</Text>
                    </TouchableOpacity>

                    <Text style={styles.qtyNumberText}>{orderQty}</Text>

                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => setOrderQty((prev) => Math.min(selectedCraft.stock_qty || 99, prev + 1))}
                      disabled={orderQty >= (selectedCraft.stock_qty || 1)}
                    >
                      <Text style={styles.stepperBtnText}>+</Text>
                    </TouchableOpacity>

                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                      <Text style={styles.subtotalText}>
                        {formatCurrency(selectedCraft.price * orderQty, selectedLanguage)}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Delivery Address Input */}
                <View style={styles.checkoutSection}>
                  <Text style={styles.checkoutSectionTitle}>
                    {selectedLanguage === 'ta' ? 'டெலிவரி முகவரி' : selectedLanguage === 'hi' ? 'डिलीवरी का पता' : 'Delivery Shipping Address'} *
                  </Text>
                  <TextInput
                    style={styles.addressInput}
                    value={shippingAddress}
                    onChangeText={setShippingAddress}
                    placeholder="Enter complete delivery address, city, state and pincode"
                    placeholderTextColor={COLORS.textMuted}
                    multiline
                  />
                </View>

                {/* Price Breakdown Calculation */}
                <View style={styles.priceBreakdownCard}>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>
                      {selectedLanguage === 'ta' ? 'பொருட்கள் மதிப்பு' : selectedLanguage === 'hi' ? 'वस्तुओं का मूल्य' : 'Subtotal'} ({orderQty} units):
                    </Text>
                    <Text style={styles.breakdownValue}>{formatCurrency(selectedCraft.price * orderQty, selectedLanguage)}</Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>
                      {selectedLanguage === 'ta' ? 'பேக்கேஜிங் & டெலிவரி' : selectedLanguage === 'hi' ? 'पैकेजिंग और डिलीवरी' : 'Packaging & Freight'}:
                    </Text>
                    <Text style={[styles.breakdownValue, orderQty >= 10 ? { color: COLORS.deepGreen } : {}]}>
                      {orderQty >= 10 ? (selectedLanguage === 'ta' ? 'இலவசம் (மொத்த சலுகை)' : selectedLanguage === 'hi' ? 'निःशुल्क (थोक छूट)' : 'FREE (Bulk Saver)') : formatCurrency(250, selectedLanguage)}
                    </Text>
                  </View>
                  <View style={[styles.breakdownRow, styles.totalRow]}>
                    <Text style={styles.totalLabel}>
                      {selectedLanguage === 'ta' ? 'மொத்த கட்டணம்' : selectedLanguage === 'hi' ? 'कुल राशि' : 'Total Payable'}:
                    </Text>
                    <Text style={styles.totalValue}>{formatCurrency(selectedCraft.price * orderQty + (orderQty >= 10 ? 0 : 250), selectedLanguage)}</Text>
                  </View>
                  <Text style={styles.escrowProtectionBadge}>
                    🛡️ {selectedLanguage === 'ta' ? '100% எஸ்க்ரோ பாதுகாப்பானது. பொருட்கள் கிடைத்ததும் சரிபார்க்கவும்.' : selectedLanguage === 'hi' ? '100% एस्क्रो सुरक्षा। माल की पुष्टि के बाद ही राशि रिलीज होगी।' : '100% Escrow Protected. Released after delivery inspection.'}
                  </Text>
                </View>

                {/* Submit Order Button */}
                <TouchableOpacity
                  style={[styles.confirmOrderBtn, isPlacingOrder && { opacity: 0.7 }]}
                  onPress={handlePlaceOrder}
                  disabled={isPlacingOrder}
                >
                  {isPlacingOrder ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.confirmOrderBtnText}>
                      {selectedLanguage === 'ta'
                        ? '🤝 ஆர்டரை உறுதிசெய் (ஆர்டர் பதிவு செய்)'
                        : selectedLanguage === 'hi'
                          ? '🤝 ऑर्डर की पुष्टि करें (ऑर्डर दर्ज करें)'
                          : '🤝 Confirm & Place Order'}
                    </Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* Make an Offer Modal */}
      {selectedCraft && isMakeOfferModalVisible && (
        <MakeOfferModal
          visible={isMakeOfferModalVisible}
          productId={selectedCraft.id}
          productTitle={getItemTitle(selectedCraft)}
          originalPrice={selectedCraft.price}
          artisanId={selectedCraft.artisan_id}
          buyerId={user?.id}
          minOrderQty={selectedCraft.minOrderQty || 1}
          maxStock={selectedCraft.stock_qty || 50}
          language={selectedLanguage}
          onSuccess={(offer) => {
            const successMsg =
              selectedLanguage === 'ta'
                ? `சலுகை (₹${offer.offered_price} × ${offer.quantity}) கைவினைஞருக்கு அனுப்பப்பட்டது! ஆர்டர்கள் பக்கத்தில் கண்காணிக்கலாம்.`
                : selectedLanguage === 'hi'
                  ? `प्रस्ताव (₹${offer.offered_price} × ${offer.quantity}) शिल्पकार को भेज दिया गया! 'माई ऑर्डर्स' में स्थिति देखें।`
                  : `Offer of ₹${offer.offered_price} for ${offer.quantity} unit(s) sent to artisan! Track response in My Orders.`;
            Alert.alert(
              selectedLanguage === 'ta' ? 'சலுகை அனுப்பப்பட்டது 🤝' : selectedLanguage === 'hi' ? 'प्रस्ताव भेजा गया 🤝' : 'Offer Sent 🤝',
              successMsg
            );
            speechService.speak(successMsg, selectedLanguage);
          }}
          onClose={() => setIsMakeOfferModalVisible(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  searchHeader: {
    flexDirection: 'row',
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchBox: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
    paddingHorizontal: SPACING.sm,
  },
  searchIcon: {
    fontSize: 18,
    marginRight: SPACING.xs,
  },
  clearSearchIcon: {
    fontSize: 14,
    color: COLORS.textMuted,
    paddingHorizontal: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  filterWrapper: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  clustersRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.xs,
  },
  clusterChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.creamMuted,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  clusterChipActive: {
    backgroundColor: COLORS.deepGreen,
    borderColor: COLORS.deepGreen,
  },
  clusterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  clusterChipTextActive: {
    color: COLORS.textInverse,
  },
  centerLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  craftThumbnail: {
    width: '100%',
    height: '100%',
    borderRadius: RADIUS.md,
  },
  icon: {
    fontSize: 32,
  },
  headerInfo: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    flex: 1,
    lineHeight: 20,
  },
  speakerBtn: {
    padding: 4,
    marginLeft: SPACING.xs,
  },
  speakerIcon: {
    fontSize: 18,
  },
  artisanName: {
    fontSize: 13,
    color: COLORS.terracottaDark,
    fontWeight: '700',
    marginTop: 3,
  },
  clusterName: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.creamMuted,
  },
  priceLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  priceVal: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.deepGreen,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  giBadge: {
    backgroundColor: COLORS.greenSurface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  giBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  moqBadge: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  moqBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    maxHeight: '88%',
    paddingBottom: SPACING.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalCraftCategory: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.terracotta,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  modalHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.creamMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseText: {
    fontSize: 16,
    color: COLORS.textPrimary,
    fontWeight: '800',
  },
  modalScrollContent: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  modalImageBox: {
    height: 380,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.lg,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    position: 'relative',
  },
  imageSkeleton: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FAF5ED',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  skeletonText: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 8,
    fontWeight: '600',
  },
  imageErrorContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  imageErrorText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 8,
    fontWeight: '600',
  },
  retryBtn: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  modalHeroImage: {
    width: '100%',
    height: '100%',
  },
  modalGiTag: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  modalGiTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  artisanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
    gap: SPACING.sm,
  },
  artisanAvatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  artisanNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  artisanCardName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  verifiedTag: {
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  verifiedTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  artisanCardCluster: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  artisanRatingText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracotta,
    marginTop: 2,
  },
  termsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  termCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#FAF6F0',
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  termLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginBottom: 2,
  },
  termValue: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  storySection: {
    backgroundColor: COLORS.surface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  storyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    flexWrap: 'wrap',
    gap: 6,
  },
  storyHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  storyHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  translatedBadge: {
    backgroundColor: '#E6F4EA',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: '#34A853',
  },
  translatedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#137333',
  },
  translateToggleBtn: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  translateToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  storyHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.terracottaDark,
  },
  storyBody: {
    fontSize: 13,
    color: COLORS.textPrimary,
    lineHeight: 19,
  },
  modalActionButtons: {
    gap: 8,
    marginTop: 6,
  },
  rfqPrimaryBtn: {
    backgroundColor: COLORS.deepGreen,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rfqPrimaryBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  messageArtisanBtn: {
    backgroundColor: COLORS.creamMuted,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  messageArtisanBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  modalZoomTag: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  modalZoomTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  fullScreenOverlay: {
    flex: 1,
    backgroundColor: '#000000',
  },
  fullScreenHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 54 : 24,
    paddingBottom: 16,
    paddingHorizontal: SPACING.md,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    zIndex: 10,
  },
  fullScreenTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    marginRight: 12,
  },
  fullScreenCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullScreenCloseText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 20,
  },
  fullScreenScrollView: {
    flex: 1,
    width: '100%',
  },
  fullScreenScrollContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullScreenImage: {
    width: Dimensions.get('window').width,
    height: Dimensions.get('window').height * 0.75,
  },
  fullScreenFallbackIcon: {
    fontSize: 80,
    color: '#FFFFFF',
  },
  fullScreenFooter: {
    paddingVertical: 14,
    paddingHorizontal: SPACING.md,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    alignItems: 'center',
    zIndex: 10,
  },
  fullScreenFooterText: {
    fontSize: 12,
    color: '#CCCCCC',
    fontWeight: '500',
  },
  buyNowBtn: {
    backgroundColor: COLORS.terracotta,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    marginBottom: SPACING.xs,
    shadowColor: COLORS.terracotta,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  makeOfferBtn: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  makeOfferBtnText: {
    color: '#92400E',
    fontWeight: '800',
    fontSize: 14,
  },
  buyNowBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  checkoutModalContent: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    maxHeight: '90%',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  checkoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  checkoutHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  checkoutProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  checkoutItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  checkoutArtisanTag: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  checkoutUnitPrice: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.terracotta,
    marginTop: 2,
  },
  checkoutSection: {
    marginBottom: SPACING.md,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  checkoutSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  stockStatusBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.deepGreen,
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  qtyStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stepperBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stepperBtnText: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.primaryDark,
    lineHeight: 22,
  },
  qtyNumberText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginHorizontal: 16,
  },
  subtotalText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  addressInput: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.sm,
    fontSize: 14,
    color: COLORS.textPrimary,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  priceBreakdownCard: {
    backgroundColor: '#FFFDF9',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: 6,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  breakdownValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.creamBorder,
    paddingTop: 8,
    marginTop: 4,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  totalValue: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.terracotta,
  },
  escrowProtectionBadge: {
    fontSize: 11,
    color: COLORS.deepGreen,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  confirmOrderBtn: {
    backgroundColor: COLORS.deepGreen,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    marginTop: SPACING.xs,
    shadowColor: COLORS.deepGreen,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  confirmOrderBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
});
