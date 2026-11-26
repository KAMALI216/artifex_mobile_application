import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Share,
  Image,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { EmptyState } from '@/components/EmptyState';
import { Toast } from '@/components/Toast';
import { ProductQrModal } from '@/components/ProductQrModal';
import { supabase } from '@/services/supabase';
import { createSafeRealtimeSubscription } from '@/services/realtimeLifecycle';
import { getStoragePublicUrl, getStorageSignedUrl } from '@/services/storageImageResolver';
import {
  catalogSupabaseService,
  ProductItem,
  KAMALI_ARTISAN_ID,
} from '@/services/catalogSupabase';

export type { ProductItem };

function ProductCardImage({ item, style }: { item: ProductItem; style?: any }) {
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
    <View style={[styles.iconBox, style]}>
      {loading && !hasError && (
        <ActivityIndicator
          size="small"
          color={COLORS.terracotta}
          style={StyleSheet.absoluteFillObject}
        />
      )}
      {displayUri && !hasError ? (
        <Image
          key={`${item.id}-${displayUri}`}
          source={{ uri: displayUri }}
          style={styles.cardImage}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={handleImageError}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.fallbackContainer}>
          <Text style={styles.productIcon}>{item.image_icon}</Text>
        </View>
      )}
    </View>
  );
}

export default function ArtisanProductsScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const isGuest = useAuthStore((state) => state.isGuest);

  const currentUserId = user?.id || profile?.id || '';
  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(currentUserId);
  const activeArtisanId = isUUID ? currentUserId : (isGuest ? KAMALI_ARTISAN_ID : '');

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'published' | 'draft' | 'out_of_stock' | 'archived'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shareModalItem, setShareModalItem] = useState<ProductItem | null>(null);
  const [qrModalItem, setQrModalItem] = useState<ProductItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadProducts = useCallback(async (isRefresh = false) => {
    if (!activeArtisanId) {
      setProducts([]);
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    if (isRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      const items = await catalogSupabaseService.fetchArtisanProducts(activeArtisanId);
      setProducts(items);
    } catch (err) {
      console.warn('Error fetching artisan products from Supabase:', err);
      setProducts([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [activeArtisanId]);

  // Immediately refresh products whenever screen regains focus (e.g. returning from add-product)
  useFocusEffect(
    useCallback(() => {
      loadProducts();
    }, [loadProducts])
  );

  // Real-time synchronization: subscribe to database changes via safe channel (.channel() lifecycle) for this artisan's products
  useEffect(() => {
    if (!activeArtisanId) return;

    const sub = createSafeRealtimeSubscription({
      topic: `products:artisan:${activeArtisanId}`,
      changes: [
        {
          options: {
            event: '*',
            schema: 'public',
            table: 'products',
            filter: `artisan_id=eq.${activeArtisanId}`,
          },
          callback: () => {
            loadProducts(true);
          },
        },
      ],
      onError: (err) => {
        console.warn('[artisan/products] Realtime subscription error:', err?.message || err);
      },
    });

    return () => {
      sub.unsubscribe();
    };
  }, [activeArtisanId, loadProducts]);

  const getItemTitle = (item: ProductItem) => {
    if (selectedLanguage === 'ta') return item.title_ta || item.title;
    if (selectedLanguage === 'hi') return item.title_hi || item.title;
    return item.title;
  };

  const getItemStory = (item: ProductItem) => {
    if (selectedLanguage === 'ta') return item.story_ta || item.story;
    if (selectedLanguage === 'hi') return item.story_hi || item.story;
    return item.story;
  };

  const filteredProducts = products.filter((item) => {
    if (filter === 'archived') {
      if (item.status !== 'archived') return false;
    } else {
      if (item.status === 'archived') return false;
      if (filter === 'published' && (item.status !== 'published' || item.stock_qty <= 0)) return false;
      if (filter === 'draft' && item.status !== 'draft') return false;
      if (filter === 'out_of_stock' && item.status !== 'out_of_stock' && item.stock_qty > 0) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const currentTitle = getItemTitle(item).toLowerCase();
      return (
        currentTitle.includes(q) ||
        item.cluster.toLowerCase().includes(q) ||
        item.craft_type.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'உங்கள் தயாரிப்புகள் மேலாண்மை. தயாரிப்புகளைத் திருத்தவும், நகலெடுக்கவும் அல்லது வாட்ஸ்அப்பில் பகிரவும்.'
      : selectedLanguage === 'hi'
        ? 'आपके उत्पादों का प्रबंधन। यहाँ आप अपने उत्पादों को संपादित, प्रतिलिपि, संग्रहित या व्हाट्सएप पर साझा कर सकते हैं।'
        : 'Artisan catalog manager. Here you can edit, duplicate, archive, or share your crafts on WhatsApp.';

  const handleSpeakProduct = (item: ProductItem) => {
    speechService.triggerHaptic('light');
    const title = getItemTitle(item);
    const story = getItemStory(item);
    const speech =
      selectedLanguage === 'ta'
        ? `${title}. விலை: ₹${item.price}. இருப்பு: ${item.stock_qty}. ${story}`
        : selectedLanguage === 'hi'
          ? `${title}. मूल्य: ₹${item.price}. स्टॉक: ${item.stock_qty} नग. ${story}`
          : `${title}. Price: ₹${item.price}. Stock: ${item.stock_qty} units. ${story}`;
    speechService.speak(speech, selectedLanguage);
  };

  const handleToggleSelect = (id: string) => {
    speechService.triggerHaptic('light');
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDuplicate = async (item: ProductItem) => {
    speechService.triggerHaptic('medium');
    const copySuffix = selectedLanguage === 'ta' ? ' (நகல்)' : selectedLanguage === 'hi' ? ' (प्रतिलिपि)' : ' (Copy)';
    const tempId = 'prod-' + Date.now();
    const duplicatedLocal: ProductItem = {
      ...item,
      id: tempId,
      title: `${item.title}${copySuffix}`,
      title_hi: item.title_hi ? `${item.title_hi} (प्रतिलिपि)` : undefined,
      title_ta: item.title_ta ? `${item.title_ta} (நகல்)` : undefined,
      status: 'draft',
    };
    setProducts((prev) => [duplicatedLocal, ...prev]);

    // Persist to Supabase if not in guest mode
    if (!isGuest && activeArtisanId) {
      const dbDuplicated = await catalogSupabaseService.duplicateProduct(item, activeArtisanId);
      if (dbDuplicated) {
        setProducts((prev) => prev.map((p) => (p.id === tempId ? dbDuplicated : p)));
      }
    }

    setToastMessage(
      selectedLanguage === 'ta'
        ? 'தயாரிப்பின் வரைவு நகல் உருவாக்கப்பட்டது! ✓'
        : selectedLanguage === 'hi'
          ? 'उत्पाद की प्रतिलिपि ड्राफ्ट में बनाई गई! ✓'
          : 'Draft copy created successfully! ✓'
    );
  };

  const handleArchive = async (id: string) => {
    speechService.triggerHaptic('medium');
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: 'archived' } : p))
    );
    if (!isGuest) {
      await catalogSupabaseService.archiveProduct(id);
    }
    setToastMessage(
      selectedLanguage === 'ta'
        ? 'தயாரிப்பு காப்பகப்படுத்தப்பட்டது! 📦'
        : selectedLanguage === 'hi'
          ? 'उत्पाद संग्रहित कर दिया गया! 📦'
          : 'Product archived! 📦'
    );
  };

  const handleDeleteProduct = (item: ProductItem) => {
    speechService.triggerHaptic('medium');
    const title = getItemTitle(item);
    Alert.alert(
      selectedLanguage === 'ta' ? 'தயாரிப்பை நீக்கு' : selectedLanguage === 'hi' ? 'उत्पाद हटाएं' : 'Delete Craft Product',
      selectedLanguage === 'ta'
        ? `"${title}" தயாரிப்பை நீக்க உறுதிசெய்கிறீர்களா?`
        : selectedLanguage === 'hi'
          ? `क्या आप वाकई "${title}" को हमेशा के लिए हटाना चाहते हैं?`
          : `Are you sure you want to delete "${title}"?`,
      [
        {
          text: selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'रद्द करें' : 'Cancel',
          style: 'cancel',
        },
        {
          text: selectedLanguage === 'ta' ? 'நீக்கு' : selectedLanguage === 'hi' ? 'हटाएं' : 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (isGuest) {
              setProducts((prev) => prev.filter((p) => p.id !== item.id));
              setToastMessage('Product deleted! ✓');
              return;
            }
            const res = await catalogSupabaseService.safeDeleteProduct(item.id);
            if (!res.success && res.hasOrders) {
              Alert.alert(
                selectedLanguage === 'ta' ? 'காப்பகப்படுத்த வேண்டும்' : selectedLanguage === 'hi' ? 'संग्रह करें' : 'Archive Product Instead',
                selectedLanguage === 'ta'
                  ? 'இந்த தயாரிப்புக்கு முந்தைய ஆர்டர்கள் இருப்பதால் நிரந்தரமாக நீக்க முடியாது. காப்பகப்படுத்த விரும்புகிறீர்களா?'
                  : selectedLanguage === 'hi'
                    ? 'इस उत्पाद के लिए पूर्व ऑर्डर मौजूद हैं इसलिए इसे हटाया नहीं जा सकता। क्या आप इसे संग्रहित करना चाहते हैं?'
                    : 'This product has existing order history and cannot be deleted. Would you like to archive it instead?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: selectedLanguage === 'ta' ? 'காப்பகப்படுத்து' : selectedLanguage === 'hi' ? 'संग्रहीत करें' : 'Archive',
                    onPress: () => handleArchive(item.id),
                  },
                ]
              );
            } else if (res.success) {
              setProducts((prev) => prev.filter((p) => p.id !== item.id));
              setToastMessage(
                selectedLanguage === 'ta'
                  ? 'தயாரிப்பு நீக்கப்பட்டது! ✓'
                  : selectedLanguage === 'hi'
                    ? 'उत्पाद सफलतापूर्वक हटा दिया गया! ✓'
                    : 'Product deleted permanently! ✓'
              );
            } else {
              Alert.alert('Error', res.error || 'Failed to delete product');
            }
          },
        },
      ]
    );
  };

  const handleToggleStock = async (id: string) => {
    speechService.triggerHaptic('light');
    const target = products.find((p) => p.id === id);
    if (!target) return;

    const isOOS = target.status === 'out_of_stock' || target.stock_qty === 0;
    const newStock = isOOS ? 10 : 0;
    const newStatus = isOOS ? 'published' : 'out_of_stock';

    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatus, stock_qty: newStock } : p))
    );

    if (!isGuest) {
      await catalogSupabaseService.updateStock(id, newStock);
    }
  };

  const handleBulkAction = async (action: 'archive' | 'out_of_stock' | 'delete') => {
    speechService.triggerHaptic('medium');
    if (selectedIds.length === 0) return;

    if (action === 'archive') {
      setProducts((prev) =>
        prev.map((p) => (selectedIds.includes(p.id) ? { ...p, status: 'archived' } : p))
      );
      if (!isGuest) {
        await catalogSupabaseService.bulkArchiveProducts(selectedIds);
      }
      setToastMessage(
        selectedLanguage === 'ta'
          ? `${selectedIds.length} பொருட்கள் காப்பகப்படுத்தப்பட்டன ✓`
          : selectedLanguage === 'hi'
            ? `${selectedIds.length} उत्पाद संग्रहित किए गए ✓`
            : `${selectedIds.length} products archived ✓`
      );
    } else if (action === 'out_of_stock') {
      setProducts((prev) =>
        prev.map((p) => (selectedIds.includes(p.id) ? { ...p, status: 'out_of_stock', stock_qty: 0 } : p))
      );
      if (!isGuest) {
        await catalogSupabaseService.bulkZeroStockProducts(selectedIds);
      }
      setToastMessage(
        selectedLanguage === 'ta'
          ? `${selectedIds.length} பொருட்கள் இருப்பில்லை என மாற்றப்பட்டன ✓`
          : selectedLanguage === 'hi'
            ? `${selectedIds.length} उत्पाद आउट-ऑफ-स्टॉक किए गए ✓`
            : `${selectedIds.length} products marked Out of Stock ✓`
      );
    } else if (action === 'delete') {
      setProducts((prev) => prev.filter((p) => !selectedIds.includes(p.id)));
      if (!isGuest) {
        await catalogSupabaseService.bulkDeleteProducts(selectedIds);
      }
      setToastMessage(
        selectedLanguage === 'ta'
          ? `${selectedIds.length} பொருட்கள் நீக்கப்பட்டன`
          : selectedLanguage === 'hi'
            ? `${selectedIds.length} उत्पाद हटा दिए गए`
            : `${selectedIds.length} products deleted`
      );
    }
    setSelectedIds([]);
    setIsBulkMode(false);
  };

  const handleNativeShare = async (item: ProductItem) => {
    speechService.triggerHaptic('light');
    try {
      const shareTitle = getItemTitle(item);
      const shareMsg =
        selectedLanguage === 'ta'
          ? `✨ ${shareTitle} - உண்மையான கைவினைப்பொருள்\nகைவினை: ${item.craft_type}\nவிலை: ₹${item.price}\nஆர்டிஃபெக்ஸில் காண்க: https://artifex.market/p/${item.id}`
          : selectedLanguage === 'hi'
            ? `✨ ${shareTitle} - प्रामाणिक हस्तशिल्प\nकला: ${item.craft_type}\nमूल्य: ₹${item.price}\nआर्टिफ़ेक्स पर देखें: https://artifex.market/p/${item.id}`
            : `✨ ${shareTitle} - Authentic Craft\nType: ${item.craft_type}\nPrice: ₹${item.price}\nView on Artifex: https://artifex.market/p/${item.id}`;
      await Share.share({ message: shareMsg });
    } catch {
      // Ignore
    }
  };

  return (
    <View style={styles.container}>
      {toastMessage && (
        <Toast message={toastMessage} type="success" onDismiss={() => setToastMessage(null)} />
      )}

      {/* Header controls with Speech & View Toggle */}
      <View style={styles.topControlBar}>
        <View style={styles.headerLeft}>
          <Text style={styles.screenHeading}>
            {selectedLanguage === 'ta'
              ? `என் கைவினைப் பொருட்கள் (${filteredProducts.length})`
              : selectedLanguage === 'hi'
                ? `मेरे शिल्प (${filteredProducts.length})`
                : `My Products (${filteredProducts.length})`}
          </Text>
          <TouchableOpacity
            style={styles.viewToggleBtn}
            onPress={() => setViewMode((m) => (m === 'list' ? 'grid' : 'list'))}
          >
            <Text style={styles.viewToggleText}>
              {selectedLanguage === 'ta'
                ? (viewMode === 'list' ? '⊞ கட்டம்' : '☰ பட்டியல்')
                : selectedLanguage === 'hi'
                  ? (viewMode === 'list' ? '⊞ ग्रिड' : '☰ सूची')
                  : (viewMode === 'list' ? '⊞ Grid' : '☰ List')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[styles.bulkToggleBtn, isBulkMode && styles.bulkToggleBtnActive]}
            onPress={() => {
              setIsBulkMode(!isBulkMode);
              setSelectedIds([]);
            }}
          >
            <Text style={[styles.bulkToggleText, isBulkMode && styles.bulkToggleTextActive]}>
              {isBulkMode
                ? (selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'रद्द करें' : 'Cancel')
                : (selectedLanguage === 'ta' ? 'மொத்த தேர்வு' : selectedLanguage === 'hi' ? 'बल्क चयन' : 'Bulk Select')}
            </Text>
          </TouchableOpacity>
          <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
        </View>
      </View>

      {/* Search Input Bar */}
      <View style={styles.searchBar}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder={
            selectedLanguage === 'ta'
              ? 'தயாரிப்பு அல்லது கைவினை தேடவும்...'
              : selectedLanguage === 'hi'
                ? 'उत्पाद का नाम या शिल्प खोजें...'
                : 'Search craft by name or type...'
          }
          placeholderTextColor={COLORS.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Text style={styles.clearIcon}>✖</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Tabs */}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterTabsRow}>
          <TouchableOpacity
            style={[styles.filterTab, filter === 'all' && styles.filterTabActive]}
            onPress={() => setFilter('all')}
          >
            <Text style={[styles.filterTabText, filter === 'all' && styles.filterTabTextActive]}>
              {selectedLanguage === 'ta' ? 'அனைத்தும்' : selectedLanguage === 'hi' ? 'सभी' : 'All'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterTab, filter === 'published' && styles.filterTabActive]}
            onPress={() => setFilter('published')}
          >
            <Text style={[styles.filterTabText, filter === 'published' && styles.filterTabTextActive]}>
              {selectedLanguage === 'ta'
                ? `வெளியானது (${products.filter((p) => p.status === 'published' && p.stock_qty > 0).length})`
                : selectedLanguage === 'hi'
                  ? `प्रकाशित (${products.filter((p) => p.status === 'published' && p.stock_qty > 0).length})`
                  : `Published (${products.filter((p) => p.status === 'published' && p.stock_qty > 0).length})`}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterTab, filter === 'draft' && styles.filterTabActive]}
            onPress={() => setFilter('draft')}
          >
            <Text style={[styles.filterTabText, filter === 'draft' && styles.filterTabTextActive]}>
              {selectedLanguage === 'ta'
                ? `வரைவு (${products.filter((p) => p.status === 'draft').length})`
                : selectedLanguage === 'hi'
                  ? `ड्राफ्ट (${products.filter((p) => p.status === 'draft').length})`
                  : `Draft (${products.filter((p) => p.status === 'draft').length})`}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterTab, filter === 'out_of_stock' && styles.filterTabActive]}
            onPress={() => setFilter('out_of_stock')}
          >
            <Text style={[styles.filterTabText, filter === 'out_of_stock' && styles.filterTabTextActive]}>
              {selectedLanguage === 'ta'
                ? `இருப்பில்லை (${products.filter((p) => p.status === 'out_of_stock' || p.stock_qty <= 0).length})`
                : selectedLanguage === 'hi'
                  ? `स्टॉक समाप्त (${products.filter((p) => p.status === 'out_of_stock' || p.stock_qty <= 0).length})`
                  : `Out of Stock (${products.filter((p) => p.status === 'out_of_stock' || p.stock_qty <= 0).length})`}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterTab, filter === 'archived' && styles.filterTabActive]}
            onPress={() => setFilter('archived')}
          >
            <Text style={[styles.filterTabText, filter === 'archived' && styles.filterTabTextActive]}>
              {selectedLanguage === 'ta'
                ? `காப்பகம் (${products.filter((p) => p.status === 'archived').length})`
                : selectedLanguage === 'hi'
                  ? `संग्रहित (${products.filter((p) => p.status === 'archived').length})`
                  : `Archived (${products.filter((p) => p.status === 'archived').length})`}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Bulk Action Toolbar */}
      {isBulkMode && selectedIds.length > 0 && (
        <View style={styles.bulkToolbar}>
          <Text style={styles.bulkCountText}>
            {selectedLanguage === 'ta'
              ? `${selectedIds.length} தேர்வு`
              : selectedLanguage === 'hi'
                ? `${selectedIds.length} चयनित`
                : `${selectedIds.length} Selected`}
          </Text>
          <View style={styles.bulkActionButtons}>
            <TouchableOpacity style={styles.bulkBtn} onPress={() => handleBulkAction('archive')}>
              <Text style={styles.bulkBtnText}>
                {selectedLanguage === 'ta' ? '📦 காப்பகம்' : selectedLanguage === 'hi' ? '📦 संग्रहित' : '📦 Archive'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.bulkBtn} onPress={() => handleBulkAction('out_of_stock')}>
              <Text style={styles.bulkBtnText}>
                {selectedLanguage === 'ta' ? '🏷️ இருப்பு 0' : selectedLanguage === 'hi' ? '🏷️ स्टॉक 0' : '🏷️ Zero Stock'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.bulkBtn, styles.bulkDeleteBtn]} onPress={() => handleBulkAction('delete')}>
              <Text style={[styles.bulkBtnText, { color: '#FFF' }]}>
                {selectedLanguage === 'ta' ? '🗑️ நீக்கு' : selectedLanguage === 'hi' ? '🗑️ हटाएं' : '🗑️ Delete'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Products FlatList (supports Grid & List) */}
      {isLoading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 }}>
          <ActivityIndicator size="large" color={COLORS.terracotta} />
          <Text style={{ marginTop: 12, fontSize: 13, color: COLORS.textMuted, fontWeight: '600' }}>
            {selectedLanguage === 'ta'
              ? 'ஏற்றுகிறது...'
              : selectedLanguage === 'hi'
                ? 'लोड हो रहा है...'
                : 'Loading...'}
          </Text>
        </View>
      ) : (
        <FlatList
          key={viewMode}
          data={filteredProducts}
          numColumns={viewMode === 'grid' ? 2 : 1}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => loadProducts(true)}
              colors={[COLORS.terracotta]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              title={
                selectedLanguage === 'ta'
                  ? 'தயாரிப்புகள் எதுவும் இல்லை'
                  : selectedLanguage === 'hi'
                    ? 'कोई उत्पाद नहीं मिला'
                    : 'No Crafts Found'
              }
              description={
                selectedLanguage === 'ta'
                  ? 'இந்த வடிகட்டலில் கைவினை எதுவும் இல்லை.'
                  : selectedLanguage === 'hi'
                    ? 'इस फ़िल्टर में कोई शिल्प मौजूद नहीं है।'
                    : 'No products found matching this filter.'
              }
              actionLabel={
                selectedLanguage === 'ta'
                  ? 'புதிய கைவினை சேர்க்க ➕'
                  : selectedLanguage === 'hi'
                    ? 'नया शिल्प जोड़ें ➕'
                    : 'Add New Craft ➕'
              }
              onAction={() => router.push('/(artisan)/add-product')}
            />
          }
          renderItem={({ item }) => {
            const isSelected = selectedIds.includes(item.id);
            const title = getItemTitle(item);

            return (
              <View
                style={[
                  viewMode === 'grid' ? styles.gridCard : styles.listCard,
                  isSelected && styles.cardSelected,
                ]}
              >
                {isBulkMode && (
                  <TouchableOpacity
                    style={styles.selectCheckbox}
                    onPress={() => handleToggleSelect(item.id)}
                  >
                    <Text style={styles.checkboxIcon}>{isSelected ? '☑️' : '⬜'}</Text>
                  </TouchableOpacity>
                )}

                {/* Clickable Product Card Body - Opens Separate Dynamic Product Details Page */}
                {viewMode === 'list' ? (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.clickableCardBody}
                    onPress={() => {
                      speechService.triggerHaptic('light');
                      router.push({ pathname: '/(artisan)/product-details', params: { id: item.id } });
                    }}
                    accessibilityLabel={`View full details for ${title}`}
                  >
                    <View style={styles.listBodyRow}>
                      <ProductCardImage item={item} style={styles.listImageContainer} />
                      <View style={styles.listDetailsCol}>
                        <View style={styles.listHeaderActionsRow}>
                          <Text style={styles.productTitle} numberOfLines={2} ellipsizeMode="tail">
                            {title}
                          </Text>
                          <View style={styles.cardHeaderActions}>
                              <TouchableOpacity
                                style={styles.speakerBtn}
                                onPress={(e) => {
                                  e.stopPropagation?.();
                                  handleSpeakProduct(item);
                                }}
                                accessibilityLabel="Read craft details aloud"
                                accessibilityRole="button"
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              >
                                <Text style={styles.speakerIcon}>🔊</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.shareIconBtn}
                                onPress={(e) => {
                                  e.stopPropagation?.();
                                  setShareModalItem(item);
                                }}
                                accessibilityLabel="Share product on WhatsApp"
                                accessibilityRole="button"
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              >
                                <Text style={styles.shareIcon}>📤</Text>
                              </TouchableOpacity>
                            </View>
                        </View>

                        <Text style={styles.clusterTag}>📍 {item.cluster}</Text>

                        <View style={styles.priceRow}>
                          <Text style={styles.priceText}>{formatCurrency(item.price, selectedLanguage)}</Text>
                          <View
                            style={[
                              styles.statusBadge,
                              item.status === 'published'
                                ? styles.statusPublished
                                : item.status === 'out_of_stock'
                                  ? styles.statusOOS
                                  : styles.statusDraft,
                            ]}
                          >
                            <Text style={styles.statusText}>
                              {item.status === 'published'
                                ? (selectedLanguage === 'ta' ? '✓ வெளியானது' : selectedLanguage === 'hi' ? '✓ प्रकाशित' : '✓ Published')
                                : item.status === 'out_of_stock'
                                  ? (selectedLanguage === 'ta' ? 'இருப்பில்லை' : selectedLanguage === 'hi' ? 'स्टॉक समाप्त' : 'Out of Stock')
                                  : (selectedLanguage === 'ta' ? '📝 வரைவு' : selectedLanguage === 'hi' ? '📝 ड्राफ्ट' : '📝 Draft')}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.clickableCardBody}
                    onPress={() => {
                      speechService.triggerHaptic('light');
                      router.push({ pathname: '/(artisan)/product-details', params: { id: item.id } });
                    }}
                    accessibilityLabel={`View full details for ${title}`}
                  >
                    <ProductCardImage item={item} style={styles.gridImageContainer} />

                    <View style={styles.gridTitleRow}>
                      <Text style={styles.productTitle} numberOfLines={2} ellipsizeMode="tail">
                        {title}
                      </Text>
                      <View style={styles.cardHeaderActions}>
                          <TouchableOpacity
                            style={styles.speakerBtn}
                            onPress={(e) => {
                              e.stopPropagation?.();
                              handleSpeakProduct(item);
                            }}
                            accessibilityLabel="Read craft details aloud"
                            accessibilityRole="button"
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Text style={styles.speakerIcon}>🔊</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.shareIconBtn}
                            onPress={(e) => {
                              e.stopPropagation?.();
                              setShareModalItem(item);
                            }}
                            accessibilityLabel="Share product on WhatsApp"
                            accessibilityRole="button"
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Text style={styles.shareIcon}>📤</Text>
                          </TouchableOpacity>
                        </View>
                    </View>

                    <Text style={styles.clusterTag} numberOfLines={1}>📍 {item.cluster}</Text>

                    <View style={styles.priceRow}>
                      <Text style={styles.priceText}>{formatCurrency(item.price, selectedLanguage)}</Text>
                      <View
                        style={[
                          styles.statusBadge,
                          item.status === 'published'
                            ? styles.statusPublished
                            : item.status === 'out_of_stock'
                              ? styles.statusOOS
                              : styles.statusDraft,
                        ]}
                      >
                        <Text style={styles.statusText}>
                          {item.status === 'published'
                            ? (selectedLanguage === 'ta' ? '✓ வெளியானது' : selectedLanguage === 'hi' ? '✓ प्रकाशित' : '✓ Published')
                            : item.status === 'out_of_stock'
                              ? (selectedLanguage === 'ta' ? 'இருப்பில்லை' : selectedLanguage === 'hi' ? 'स्टॉक समाप्त' : 'Out of Stock')
                              : (selectedLanguage === 'ta' ? '📝 வரைவு' : selectedLanguage === 'hi' ? '📝 ड्राफ्ट' : '📝 Draft')}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                )}

                {/* Item Action Buttons Bar */}
                {/* Item Action Buttons Bar: Edit | Copy | Set Zero | QR Code | Delete */}
                <View style={styles.cardActionRow}>
                  {/* 1. Edit */}
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => router.push('/(artisan)/add-product')}
                    accessibilityRole="button"
                    accessibilityLabel={selectedLanguage === 'ta' ? 'திருத்து' : selectedLanguage === 'hi' ? 'संपादित करें' : 'Edit craft'}
                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  >
                    <Text style={styles.actionBtnText}>
                      {selectedLanguage === 'ta' ? '✏️ திருத்து' : selectedLanguage === 'hi' ? '✏️ संपादित' : '✏️ Edit'}
                    </Text>
                  </TouchableOpacity>

                  {/* 2. Copy */}
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => handleDuplicate(item)}
                    accessibilityRole="button"
                    accessibilityLabel={selectedLanguage === 'ta' ? 'நகல்' : selectedLanguage === 'hi' ? 'प्रतिलिपि' : 'Copy craft'}
                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  >
                    <Text style={styles.actionBtnText}>
                      {selectedLanguage === 'ta' ? '📑 நகல்' : selectedLanguage === 'hi' ? '📑 प्रतिलिपि' : '📑 Copy'}
                    </Text>
                  </TouchableOpacity>

                  {/* 3. Set Zero */}
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => handleToggleStock(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel={item.status === 'out_of_stock' ? 'Add Stock' : 'Set Zero Stock'}
                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  >
                    <Text style={styles.actionBtnText}>
                      {item.status === 'out_of_stock'
                        ? (selectedLanguage === 'ta' ? '🟢 இருப்பு சேர்' : selectedLanguage === 'hi' ? '🟢 स्टॉक जोड़ें' : '🟢 Add Stock')
                        : (selectedLanguage === 'ta' ? '🔴 இருப்பு 0' : selectedLanguage === 'hi' ? '🔴 स्टॉक 0' : '🔴 Set Zero')}
                    </Text>
                  </TouchableOpacity>

                  {/* 4. QR Code (immediately beside Delete) */}
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.qrActionBtn]}
                    onPress={() => {
                      speechService.triggerHaptic('light');
                      setQrModalItem(item);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      selectedLanguage === 'ta'
                        ? 'தயாரிப்பு QR குறியீடு'
                        : selectedLanguage === 'hi'
                          ? 'उत्पाद क्यूआर कोड'
                          : 'Product QR Code'
                    }
                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  >
                    <Text style={[styles.actionBtnText, styles.qrBtnText]}>
                      📱 QR
                    </Text>
                  </TouchableOpacity>

                  {/* 5. Delete */}
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.deleteBtn]}
                    onPress={() => handleDeleteProduct(item)}
                    accessibilityRole="button"
                    accessibilityLabel={selectedLanguage === 'ta' ? 'நீக்கு' : selectedLanguage === 'hi' ? 'हटाएं' : 'Delete craft'}
                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  >
                    <Text style={[styles.actionBtnText, styles.deleteBtnText]}>
                      {selectedLanguage === 'ta' ? '🗑️ நீக்கு' : selectedLanguage === 'hi' ? '🗑️ हटाएं' : '🗑️ Delete'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Share Card Modal */}
      {shareModalItem && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShareModalItem(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.shareModalCard}>
              <Text style={styles.modalHeading}>
                {selectedLanguage === 'ta' ? 'WhatsApp பகிர்வு அட்டை 📤' : selectedLanguage === 'hi' ? 'WhatsApp शेयर कार्ड 📤' : 'WhatsApp Share Card 📤'}
              </Text>
              <View style={styles.sharePreviewBox}>
                <ProductCardImage item={shareModalItem} style={{ width: 64, height: 64, marginBottom: 8 }} />
                <Text style={styles.sharePreviewTitle}>{getItemTitle(shareModalItem)}</Text>
                <Text style={styles.sharePreviewPrice}>
                  {selectedLanguage === 'ta' ? 'விலை: ' : selectedLanguage === 'hi' ? 'मूल्य: ' : 'Price: '}₹{shareModalItem.price}
                </Text>
                <Text style={styles.sharePreviewCluster}>📍 {shareModalItem.cluster}</Text>
                <View style={styles.qrCodeBox}>
                  <Text style={styles.qrPlaceholderText}>[ QR Code ]</Text>
                  <Text style={styles.deepLinkText}>artifex://product/{shareModalItem.id}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.whatsappShareBtn}
                onPress={() => {
                  handleNativeShare(shareModalItem);
                  setShareModalItem(null);
                }}
              >
                <Text style={styles.whatsappBtnText}>
                  {selectedLanguage === 'ta' ? '💬 WhatsApp இல் பகிரவும்' : selectedLanguage === 'hi' ? '💬 WhatsApp पर भेजें' : '💬 Share on WhatsApp'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.closeModalBtn}
                onPress={() => setShareModalItem(null)}
              >
                <Text style={styles.closeModalText}>
                  {selectedLanguage === 'ta' ? 'மூடு' : selectedLanguage === 'hi' ? 'बंद करें' : 'Close'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Product QR Passport Modal */}
      <ProductQrModal
        visible={!!qrModalItem}
        onClose={() => setQrModalItem(null)}
        product={
          qrModalItem
            ? {
              id: qrModalItem.id,
              title: getItemTitle(qrModalItem),
              price: qrModalItem.price,
              categoryName: qrModalItem.craft_type,
            }
            : null
        }
        language={selectedLanguage}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topControlBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  screenHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  viewToggleBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  viewToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulkToggleBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bulkToggleBtnActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracotta,
  },
  bulkToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
  bulkToggleTextActive: {
    color: '#FFF',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.md,
    marginVertical: SPACING.xs,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    height: 40,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  searchIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
  },
  clearIcon: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  filterTabsRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    gap: 6,
    marginVertical: SPACING.xs,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  filterTab: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterTabActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracotta,
  },
  filterTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
  filterTabTextActive: {
    color: '#FFF',
  },
  bulkToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FAF0E6',
    marginHorizontal: SPACING.md,
    padding: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.terracotta,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  bulkCountText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  bulkActionButtons: {
    flexDirection: 'row',
    gap: 6,
  },
  bulkBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bulkDeleteBtn: {
    backgroundColor: '#D9534F',
    borderColor: '#D9534F',
  },
  bulkBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
  listContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  clickableCardBody: {
    width: '100%',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as any } : {}),
  },
  gridCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.sm,
    margin: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardSelected: {
    borderColor: COLORS.terracotta,
    backgroundColor: '#FFF9F5',
  },
  selectCheckbox: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 10,
  },
  checkboxIcon: {
    fontSize: 16,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  listBodyRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.xs,
  },
  listImageContainer: {
    width: 110,
    height: 110,
    borderRadius: RADIUS.md,
    backgroundColor: '#FAF6F0',
    overflow: 'hidden',
  },
  listDetailsCol: {
    flex: 1,
    justifyContent: 'space-between',
  },
  listHeaderActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 4,
  },
  gridImageContainer: {
    width: '100%',
    height: 120,
    borderRadius: RADIUS.md,
    backgroundColor: '#FAF6F0',
    overflow: 'hidden',
    marginBottom: 8,
  },
  gridTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 4,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: '#FAF6F0',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  cardImage: {
    width: '100%',
    height: '100%',
    borderRadius: RADIUS.md,
  },
  fallbackContainer: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FAF6F0',
    borderRadius: RADIUS.md,
  },
  productIcon: {
    fontSize: 24,
  },
  cardHeaderActions: {
    flexDirection: 'row',
    gap: 6,
  },
  speakerBtn: {
    padding: 4,
  },
  speakerIcon: {
    fontSize: 16,
  },
  shareIconBtn: {
    padding: 4,
  },
  shareIcon: {
    fontSize: 16,
  },
  productTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primaryDark,
    marginBottom: 2,
  },
  clusterTag: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  priceText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  statusPublished: {
    backgroundColor: '#E8F5E9',
  },
  statusDraft: {
    backgroundColor: '#FFF3E0',
  },
  statusOOS: {
    backgroundColor: '#FFEBEE',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  cardActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F0ECE4',
  },
  actionBtn: {
    backgroundColor: '#FAF6F0',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    minHeight: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
  qrActionBtn: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
  },
  qrBtnText: {
    color: '#2563EB',
  },
  deleteBtn: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
    borderWidth: 1,
  },
  deleteBtnText: {
    color: '#DC2626',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  shareModalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  modalHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primaryDark,
    marginBottom: 12,
  },
  sharePreviewBox: {
    backgroundColor: '#FAF6F0',
    borderRadius: RADIUS.md,
    padding: 12,
    width: '100%',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sharePreviewIcon: {
    fontSize: 32,
    marginBottom: 4,
  },
  sharePreviewTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryDark,
    textAlign: 'center',
  },
  sharePreviewPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.terracotta,
    marginVertical: 2,
  },
  sharePreviewCluster: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  qrCodeBox: {
    marginTop: 8,
    padding: 8,
    backgroundColor: '#FFF',
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  qrPlaceholderText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  deepLinkText: {
    fontSize: 9,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  whatsappShareBtn: {
    backgroundColor: '#25D366',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    width: '100%',
    alignItems: 'center',
    marginBottom: 8,
  },
  whatsappBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFF',
  },
  closeModalBtn: {
    paddingVertical: 6,
  },
  closeModalText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '700',
  },
});
