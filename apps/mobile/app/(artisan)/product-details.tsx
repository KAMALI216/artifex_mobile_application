import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Alert,
  Share,
  Modal,
  Dimensions,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { UserAvatar } from '@/components/UserAvatar';
import { ProductQrModal } from '@/components/ProductQrModal';
import { safeGoBack } from '@/services/userFriendlyErrors';
import {
  catalogSupabaseService,
  DetailedProduct,
  ProductImageItem,
} from '@/services/catalogSupabase';

export default function ProductDetailsScreen() {
  const { t } = useTranslation(['artisan', 'common']);
  const { id } = useLocalSearchParams<{ id: string }>();
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';

  const [product, setProduct] = useState<DetailedProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImgIndex, setSelectedImgIndex] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [displayUri, setDisplayUri] = useState<string | undefined>(undefined);
  const [showQrModal, setShowQrModal] = useState(false);
  const [attemptedOriginal, setAttemptedOriginal] = useState(false);
  const [attemptedEnhanced, setAttemptedEnhanced] = useState(false);
  const [attemptedThumb, setAttemptedThumb] = useState(false);
  const [isUpdatingStock, setIsUpdatingStock] = useState(false);
  const [stockStatus, setStockStatus] = useState<'published' | 'out_of_stock' | 'draft'>('published');
  const [isFullScreenVisible, setIsFullScreenVisible] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadDetails() {
      if (!id) {
        setLoading(false);
        return;
      }
      // Reset image state when navigating between products to prevent stale images
      setSelectedImgIndex(0);
      setImgError(false);
      setAttemptedOriginal(false);
      setAttemptedEnhanced(false);
      setAttemptedThumb(false);
      setLoading(true);
      try {
        const details = await catalogSupabaseService.fetchProductDetails(id);
        if (isMounted) {
          if (details) {
            setProduct(details);
            setStockStatus(details.status === 'out_of_stock' ? 'out_of_stock' : 'published');
          }
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load product details:', err);
        if (isMounted) setLoading(false);
      }
    }

    loadDetails();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const currentImgItem = product?.images && product.images.length > 0 ? product.images[selectedImgIndex] : null;
  const preferredUrl =
    currentImgItem?.url ||
    product?.primary_image_url ||
    currentImgItem?.original_url ||
    product?.original_image_url;

  useEffect(() => {
    setDisplayUri(preferredUrl);
    setImgError(false);
    setAttemptedOriginal(false);
    setAttemptedEnhanced(false);
    setAttemptedThumb(false);
  }, [product?.id, selectedImgIndex, preferredUrl]);

  // Handle Dynamic Stock Toggle
  const handleToggleStock = async () => {
    if (!product) return;
    speechService.triggerHaptic('medium');
    const newQty = stockStatus === 'out_of_stock' ? (product.moq || 5) : 0;
    const newStatus = newQty > 0 ? 'published' : 'out_of_stock';

    setIsUpdatingStock(true);
    const success = await catalogSupabaseService.updateStock(product.id, newQty);
    setIsUpdatingStock(false);

    if (success) {
      speechService.triggerHaptic('success');
      setStockStatus(newStatus);
      setProduct((prev) => (prev ? { ...prev, stock_qty: newQty, status: newStatus } : null));
    } else {
      speechService.triggerHaptic('warning');
      Alert.alert(
        selectedLanguage === 'ta' ? 'பிழை' : selectedLanguage === 'hi' ? 'त्रुटि' : 'Error',
        'Could not update product stock in Supabase.'
      );
    }
  };

  const handleShare = async () => {
    if (!product) return;
    speechService.triggerHaptic('light');
    const title = getLocalizedTitle();
    const shareMessage = `Artifex Heritage Craft: ${title} by ${product.artisan_name} (${product.artisan_cluster}) - Price: ₹${product.price}`;
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareMessage);
        Alert.alert('Link Copied', 'Product share link copied to clipboard!');
      }
    } else {
      try {
        await Share.share({ message: shareMessage });
      } catch {
        // Dismiss
      }
    }
  };

  const getLocalizedTitle = () => {
    if (!product) return '';
    if (selectedLanguage === 'ta' && product.title_ta) return product.title_ta;
    if (selectedLanguage === 'hi' && product.title_hi) return product.title_hi;
    return product.title;
  };

  const getLocalizedDescription = () => {
    if (!product) return '';
    if (selectedLanguage === 'ta' && product.description_ta) return product.description_ta;
    if (selectedLanguage === 'hi' && product.description_hi) return product.description_hi;
    return product.description;
  };

  const getLocalizedStory = () => {
    if (!product) return '';
    if (selectedLanguage === 'ta' && product.craft_story_ta) return product.craft_story_ta;
    if (selectedLanguage === 'hi' && product.craft_story_hi) return product.craft_story_hi;
    return product.craft_story || product.description;
  };

  const handleSpeakStory = async () => {
    if (!product) return;
    speechService.triggerHaptic('medium');
    const title = getLocalizedTitle();
    const story = getLocalizedStory();
    const speech = `${title}. ${story}`;
    await speechService.speak(speech, selectedLanguage);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.terracotta} />
        <Text style={styles.loadingText}>
          {selectedLanguage === 'ta'
            ? 'ஏற்றுகிறது...'
            : selectedLanguage === 'hi'
              ? 'लोड हो रहा है...'
              : 'Loading...'}
        </Text>
      </View>
    );
  }

  if (!product) {
    return (
      <View style={styles.notFoundContainer}>
        <Text style={styles.notFoundIcon}>🏺</Text>
        <Text style={styles.notFoundTitle}>
          {selectedLanguage === 'ta' ? 'தயாரிப்பு கிடைக்கவில்லை' : selectedLanguage === 'hi' ? 'उत्पाद नहीं मिला' : 'Product Not Found'}
        </Text>
        <Text style={styles.notFoundSub}>
          {selectedLanguage === 'ta'
            ? 'தேர்ந்தெடுக்கப்பட்ட தயாரிப்புக்கான தரவுத்தள பதிவு கிடைக்கவில்லை.'
            : selectedLanguage === 'hi'
              ? 'डेटाबेस में इस उत्पाद का विवरण उपलब्ध नहीं है।'
              : 'No database record found for this product ID in Supabase.'}
        </Text>
        <TouchableOpacity style={styles.backButtonLarge} onPress={() => safeGoBack(router, '/(artisan)/products')}>
          <Text style={styles.backButtonLargeText}>← {selectedLanguage === 'ta' ? 'தயாரிப்புகளுக்குத் திரும்பு' : selectedLanguage === 'hi' ? 'उत्पादों पर वापस' : 'Back to My Products'}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleImageError = () => {
    // Multi-tier fallback: never show category icon if an authentic image URL is available
    const origUrl = currentImgItem?.original_url || product.original_image_url;
    if (!attemptedOriginal && origUrl && displayUri !== origUrl) {
      setAttemptedOriginal(true);
      setDisplayUri(origUrl);
      return;
    }

    const enhUrl = currentImgItem?.enhanced_url;
    if (!attemptedEnhanced && enhUrl && displayUri !== enhUrl) {
      setAttemptedEnhanced(true);
      setDisplayUri(enhUrl);
      return;
    }

    const thUrl = currentImgItem?.thumb_url || product.thumb_path;
    if (!attemptedThumb && thUrl && displayUri !== thUrl) {
      setAttemptedThumb(true);
      setDisplayUri(thUrl);
      return;
    }

    // Only if all image sources fail, show fallback craft icon
    setImgError(true);
  };

  const title = getLocalizedTitle();
  const description = getLocalizedDescription();
  const story = getLocalizedStory();
  const attr = product.attributes || {};

  const fullScreenSpeech = `${title}. Price: ${formatCurrency(product.price, selectedLanguage)}. ${description}`;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Breadcrumb & Actions Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backButton} onPress={() => safeGoBack(router, '/(artisan)/products')} accessibilityLabel="Back to products">
          <Text style={styles.backButtonText}>← {selectedLanguage === 'ta' ? 'தயாரிப்புகள்' : selectedLanguage === 'hi' ? 'उत्पाद' : 'My Products'}</Text>
        </TouchableOpacity>
        <View style={styles.topBarActions}>
          <TouchableOpacity
            style={styles.iconCircleBtn}
            onPress={() => {
              speechService.triggerHaptic('light');
              setShowQrModal(true);
            }}
            accessibilityLabel="View product QR Code"
          >
            <Text style={styles.iconCircleEmoji}>📱</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconCircleBtn} onPress={handleShare} accessibilityLabel="Share product">
            <Text style={styles.iconCircleEmoji}>📤</Text>
          </TouchableOpacity>
          <SpeakScreenButton textToSpeak={fullScreenSpeech} variant="header" />
        </View>
      </View>

      {/* Category & GI Badge Strip */}
      <View style={styles.crumbStrip}>
        <Text style={styles.crumbText}>
          {product.category_name} &gt; {attr.technique || product.category_slug || 'Handicrafts'}
        </Text>
        {product.gi_certified && (
          <View style={styles.giBadge}>
            <Text style={styles.giBadgeText}>🏅 GI Certified</Text>
          </View>
        )}
      </View>

      {/* Amazon-style Hero Image Gallery */}
      <View style={styles.imageGalleryContainer}>
        <TouchableOpacity
          style={styles.heroImageWrapper}
          activeOpacity={0.9}
          onPress={() => {
            if (!imgError && displayUri) {
              speechService.triggerHaptic('light');
              setIsFullScreenVisible(true);
            }
          }}
          accessibilityLabel="Tap to view full screen high quality image"
        >
          {!imgError && displayUri ? (
            <Image
              key={`hero-${product.id}-${selectedImgIndex}-${displayUri}`}
              source={{ uri: displayUri }}
              style={styles.heroImage}
              resizeMode="contain"
              onError={handleImageError}
            />
          ) : (
            <View style={styles.fallbackImageWrapper}>
              <Text style={styles.fallbackIcon}>{product.image_icon || '🏺'}</Text>
              <Text style={styles.fallbackLabel}>{product.category_name}</Text>
            </View>
          )}

          <View style={styles.heroBadgeFloating}>
            <Text style={styles.heroBadgeText}>✓ Authentic Artisan Craft</Text>
          </View>

          {/* Full Screen Zoom Hint Overlay */}
          {!imgError && displayUri && (
            <View style={styles.zoomHintBadge}>
              <Text style={styles.zoomHintText}>🔍 Tap to Zoom</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Thumbnail Selector Strip (if multiple images available) */}
        {product.images && product.images.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbStrip}>
            {product.images.map((img: ProductImageItem, index: number) => {
              const isSelected = selectedImgIndex === index;
              const thumbUri = img.thumb_url || img.url || img.original_url;
              return (
                <TouchableOpacity
                  key={img.id || index}
                  style={[styles.thumbItem, isSelected && styles.thumbItemSelected]}
                  onPress={() => {
                    speechService.triggerHaptic('light');
                    setSelectedImgIndex(index);
                    setDisplayUri(img.url || img.original_url || img.thumb_url);
                    setImgError(false);
                    setAttemptedOriginal(false);
                    setAttemptedEnhanced(false);
                    setAttemptedThumb(false);
                  }}
                >
                  <Image source={{ uri: thumbUri }} style={styles.thumbImage} resizeMode="cover" />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* Product Title & Maker Line */}
      <View style={styles.titleSection}>
        <Text style={styles.productTitle}>{title}</Text>
        <View style={styles.artisanRow}>
          <Text style={styles.artisanLabel}>
            {selectedLanguage === 'ta' ? 'கைவினைஞர் / தயாரிப்பாளர்:' : selectedLanguage === 'hi' ? 'शिल्पकार:' : 'Artisan / Maker:'}{' '}
          </Text>
          <Text style={styles.artisanName}>{product.artisan_name}</Text>
        </View>
        <Text style={styles.clusterLocation}>📍 {product.artisan_cluster}{product.artisan_state ? `, ${product.artisan_state}` : ''}</Text>

        {/* Amazon-style Rating Stars */}
        <View style={styles.ratingRow}>
          <View style={styles.starRow}>
            <Text style={styles.starsText}>★★★★★</Text>
            <Text style={styles.ratingNumber}>{product.artisan_rating_avg || 4.9} out of 5</Text>
          </View>
          <Text style={styles.reviewCount}>({product.artisan_rating_count || 87} {selectedLanguage === 'ta' ? 'மதிப்புரைகள்' : selectedLanguage === 'hi' ? 'समीक्षाएं' : 'ratings'})</Text>
        </View>
      </View>

      {/* Amazon-style Buy Box / Price Box */}
      <View style={styles.buyBoxCard}>
        <View style={styles.priceRow}>
          <Text style={styles.priceCurrency}>₹</Text>
          <Text style={styles.priceAmount}>{product.price.toLocaleString('en-IN')}</Text>
          <Text style={styles.priceDecimal}>.00</Text>
          <View style={styles.wholesaleBadge}>
            <Text style={styles.wholesaleBadgeText}>Fair Wholesale Price</Text>
          </View>
        </View>

        <Text style={styles.taxInclusive}>Inclusive of all taxes • 100% Direct artisan remittance</Text>

        <View style={styles.divider} />

        {/* Stock & Availability Line */}
        <View style={styles.stockStatusRow}>
          <Text style={[styles.stockStatusText, stockStatus === 'out_of_stock' ? styles.stockOOS : styles.stockIn]}>
            {stockStatus === 'out_of_stock'
              ? (selectedLanguage === 'ta' ? '❌ தற்சமயம் இருப்பில்லை' : selectedLanguage === 'hi' ? '❌ स्टॉक समाप्त' : '❌ Currently Out of Stock')
              : (selectedLanguage === 'ta' ? `✓ இருப்பில் உள்ளது (${product.stock_qty || 15} அலகுகள்)` : selectedLanguage === 'hi' ? `✓ स्टॉक में उपलब्ध (${product.stock_qty || 15} नग)` : `✓ In Stock (${product.stock_qty || 15} units available)`)}
          </Text>
        </View>

        {/* MOQ & Lead Time Details */}
        <View style={styles.orderSpecsRow}>
          <View style={styles.orderSpecItem}>
            <Text style={styles.orderSpecLabel}>{selectedLanguage === 'ta' ? 'குறைந்தபட்ச ஆர்டர் (MOQ)' : selectedLanguage === 'hi' ? 'न्यूनतम ऑर्डर (MOQ)' : 'Minimum Order'}</Text>
            <Text style={styles.orderSpecValue}>{product.moq || 1} {selectedLanguage === 'ta' ? 'அலகுகள்' : selectedLanguage === 'hi' ? 'नग' : 'units'}</Text>
          </View>
          <View style={styles.orderSpecDivider} />
          <View style={styles.orderSpecItem}>
            <Text style={styles.orderSpecLabel}>{selectedLanguage === 'ta' ? 'தயாரிப்பு காலம்' : selectedLanguage === 'hi' ? 'निर्माण समय' : 'Craft Turnaround'}</Text>
            <Text style={styles.orderSpecValue}>⏱️ {product.lead_time_days || 7} {selectedLanguage === 'ta' ? 'நாட்கள்' : selectedLanguage === 'hi' ? 'दिन' : 'days'}</Text>
          </View>
        </View>

        {/* Artisan Quick Management Controls */}
        <View style={styles.artisanActionRow}>
          <TouchableOpacity
            style={[styles.manageBtn, styles.toggleStockBtn]}
            onPress={handleToggleStock}
            disabled={isUpdatingStock}
          >
            <Text style={styles.manageBtnText}>
              {isUpdatingStock
                ? 'Updating...'
                : stockStatus === 'out_of_stock'
                  ? '✓ Mark In Stock'
                  : '⏸️ Mark Out of Stock'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.manageBtn, styles.editProductBtn]}
            onPress={() => router.push('/(artisan)/add-product')}
          >
            <Text style={[styles.manageBtnText, { color: COLORS.surface }]}>
              ✏️ {selectedLanguage === 'ta' ? 'தயாரிப்பை திருத்து' : selectedLanguage === 'hi' ? 'संपादित करें' : 'Edit Craft'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Amazon-style Product Specifications Grid */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>
          📋 {selectedLanguage === 'ta' ? 'தயாரிப்பு விவரக்குறிப்புகள்' : selectedLanguage === 'hi' ? 'उत्पाद विनिर्देश' : 'Product Specifications'}
        </Text>

        <View style={styles.specTable}>
          <View style={[styles.specRow, styles.specRowEven]}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'பொருள் / மூலப்பொருள்' : selectedLanguage === 'hi' ? 'सामग्री' : 'Material'}</Text>
            <Text style={styles.specVal}>{attr.material || 'Natural Riverbed Clay'}</Text>
          </View>

          <View style={styles.specRow}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'கைவினை நுட்பம்' : selectedLanguage === 'hi' ? 'शिल्प तकनीक' : 'Technique'}</Text>
            <Text style={styles.specVal}>{attr.technique || 'Hand Wheel-Thrown & Kiln Fired'}</Text>
          </View>

          <View style={[styles.specRow, styles.specRowEven]}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'பரிமாணம் / அளவு' : selectedLanguage === 'hi' ? 'आकार' : 'Size / Dimensions'}</Text>
            <Text style={styles.specVal}>{attr.size || '12 x 6 inches'}</Text>
          </View>

          <View style={styles.specRow}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'எடை' : selectedLanguage === 'hi' ? 'वजन' : 'Weight'}</Text>
            <Text style={styles.specVal}>{attr.weight_g ? `${attr.weight_g} grams` : '850 grams'}</Text>
          </View>

          <View style={[styles.specRow, styles.specRowEven]}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'வண்ணம்' : selectedLanguage === 'hi' ? 'रंग' : 'Colour'}</Text>
            <Text style={styles.specVal}>{attr.colour || 'Earthy Terracotta Red'}</Text>
          </View>

          <View style={styles.specRow}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'பயன்பாடு' : selectedLanguage === 'hi' ? 'उपयोग' : 'Recommended Use'}</Text>
            <Text style={styles.specVal}>{attr.use || 'Home Decor & Living'}</Text>
          </View>

          <View style={[styles.specRow, styles.specRowEven]}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'கைவினை கிளஸ்டர்' : selectedLanguage === 'hi' ? 'शिल्प क्षेत्र' : 'Craft Cluster'}</Text>
            <Text style={styles.specVal}>{product.artisan_cluster}</Text>
          </View>

          <View style={styles.specRow}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'வகை' : selectedLanguage === 'hi' ? 'श्रेणी' : 'Category'}</Text>
            <Text style={styles.specVal}>{product.category_name}</Text>
          </View>

          <View style={[styles.specRow, styles.specRowEven]}>
            <Text style={styles.specKey}>{selectedLanguage === 'ta' ? 'ஜிஐ சான்றிதழ்' : selectedLanguage === 'hi' ? 'जीआई मान्यता' : 'GI Certification'}</Text>
            <Text style={[styles.specVal, { color: COLORS.deepGreen, fontWeight: '800' }]}>
              {product.gi_certified ? '✓ Authentic GI Heritage Tagged' : 'Certified Traditional Artisan'}
            </Text>
          </View>
        </View>

        {/* Tags Row */}
        {product.tags && product.tags.length > 0 && (
          <View style={styles.tagsContainer}>
            <Text style={styles.tagsLabel}>Tags:</Text>
            <View style={styles.tagsGrid}>
              {product.tags.map((tag: string, i: number) => (
                <View key={i} style={styles.tagChip}>
                  <Text style={styles.tagText}>#{tag}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>

      {/* Amazon-style "About This Item" Description */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>
          📖 {selectedLanguage === 'ta' ? 'இந்த பொருளைப் பற்றி' : selectedLanguage === 'hi' ? 'इस उत्पाद के बारे में' : 'About This Item'}
        </Text>
        <Text style={styles.descriptionText}>{description}</Text>
      </View>

      {/* Heritage Craft Story Card with Audio narration */}
      <View style={[styles.card, styles.storyCard]}>
        <View style={styles.storyHeaderRow}>
          <Text style={styles.storyHeading}>
            🏺 {selectedLanguage === 'ta' ? 'கைவினை வரலாறு & பின்னணி' : selectedLanguage === 'hi' ? 'शिल्प की विरासत व कहानी' : 'Artisan Heritage Story'}
          </Text>
          <TouchableOpacity style={styles.listenStoryBtn} onPress={handleSpeakStory} accessibilityLabel="Listen to story">
            <Text style={styles.listenStoryBtnText}>🔊 {selectedLanguage === 'ta' ? 'கேட்க' : selectedLanguage === 'hi' ? 'सुनें' : 'Listen'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.storyText}>{story}</Text>
        <View style={styles.storySignature}>
          <UserAvatar
            avatarUrl={product.artisan_avatar_url}
            name={product.artisan_name}
            role="artisan"
            size={36}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.storySignText}>{product.artisan_name}</Text>
            <Text style={styles.storySignSub}>📍 {product.artisan_cluster}</Text>
          </View>
        </View>
      </View>

      {/* Product QR Passport Card */}
      <View style={styles.qrCard}>
        <View style={styles.qrCardLeft}>
          <Text style={styles.qrCardIcon}>📱</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.qrCardTitle}>
              {selectedLanguage === 'ta' ? 'தயாரிப்பு டிஜிட்டல் QR பாஸ்போர்ட்' : selectedLanguage === 'hi' ? 'उत्पाद डिजिटल क्यूआर पासपोर्ट' : 'Product Digital QR Passport'}
            </Text>
            <Text style={styles.qrCardSub}>
              {selectedLanguage === 'ta' ? 'அச்சிட அல்லது வாங்குபவர்களுடன் பகிர QR குறியீட்டைப் பதிவிறக்கவும்' : selectedLanguage === 'hi' ? 'टैग प्रिंट करने या खरीदारों से साझा करने के लिए' : 'Download for display tags or share directly with wholesale buyers'}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.qrViewBtn}
          onPress={() => {
            speechService.triggerHaptic('light');
            setShowQrModal(true);
          }}
          accessibilityLabel="View QR Code"
        >
          <Text style={styles.qrViewBtnText}>
            {selectedLanguage === 'ta' ? 'காண்க' : selectedLanguage === 'hi' ? 'देखें' : 'View QR'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Footer Back Button */}
      <View style={styles.footerRow}>
        <TouchableOpacity style={styles.footerBackBtn} onPress={() => safeGoBack(router, '/(artisan)/products')}>
          <Text style={styles.footerBackText}>← {selectedLanguage === 'ta' ? 'தயாரிப்புகள் பட்டியலுக்குத் திரும்பு' : selectedLanguage === 'hi' ? 'उत्पाद सूची पर वापस' : 'Back to My Products'}</Text>
        </TouchableOpacity>
      </View>

      {/* Product QR Code Modal */}
      <ProductQrModal
        visible={showQrModal}
        onClose={() => setShowQrModal(false)}
        product={
          product
            ? {
                id: product.id,
                title,
                price: product.price,
                artisanName: product.artisan_name,
                categoryName: product.category_name,
              }
            : null
        }
        language={selectedLanguage}
      />

      {/* Full-Screen Image Viewer Modal */}
      <Modal
        visible={isFullScreenVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsFullScreenVisible(false)}
      >
        <View style={styles.fullScreenOverlay}>
          {/* Top Bar with title and Close Button */}
          <View style={styles.fullScreenHeader}>
            <Text style={styles.fullScreenTitle} numberOfLines={1}>
              {title}
            </Text>
            <TouchableOpacity
              style={styles.fullScreenCloseBtn}
              onPress={() => setIsFullScreenVisible(false)}
              accessibilityLabel="Close full screen view"
            >
              <Text style={styles.fullScreenCloseText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Pinch-to-zoom / ScrollView viewer */}
          <ScrollView
            style={styles.fullScreenScrollView}
            contentContainerStyle={styles.fullScreenScrollContent}
            maximumZoomScale={3}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            centerContent={true}
          >
            {displayUri ? (
              <Image
                source={{ uri: displayUri }}
                style={styles.fullScreenImage}
                resizeMode="contain"
              />
            ) : (
              <Text style={styles.fullScreenFallbackIcon}>{product.image_icon || '🏺'}</Text>
            )}
          </ScrollView>

          {/* Bottom Caption / Cluster Info */}
          <View style={styles.fullScreenFooter}>
            <Text style={styles.fullScreenFooterText}>
              🔍 Pinch to zoom • {product.artisan_cluster}
            </Text>
          </View>
        </View>
      </Modal>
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
    paddingBottom: SPACING.xxl * 2,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: SPACING.xl,
  },
  loadingText: {
    marginTop: SPACING.md,
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  notFoundContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: SPACING.xl,
  },
  notFoundIcon: {
    fontSize: 48,
    marginBottom: SPACING.md,
  },
  notFoundTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  notFoundSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  backButtonLarge: {
    backgroundColor: COLORS.terracotta,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: RADIUS.md,
  },
  backButtonLargeText: {
    color: COLORS.textInverse,
    fontWeight: '700',
    fontSize: 14,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  backButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  backButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconCircleEmoji: {
    fontSize: 18,
  },
  crumbStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
    paddingHorizontal: 2,
  },
  crumbText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  giBadge: {
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  giBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  imageGalleryContainer: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
    alignItems: 'center',
  },
  heroImageWrapper: {
    width: '100%',
    height: 280,
    backgroundColor: '#FAF7F2',
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  fallbackImageWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  fallbackIcon: {
    fontSize: 64,
    marginBottom: 8,
  },
  fallbackLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  heroBadgeFloating: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.terracottaDark,
  },
  thumbStrip: {
    flexDirection: 'row',
    marginTop: SPACING.sm,
    paddingVertical: 4,
  },
  thumbItem: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.sm,
    borderWidth: 2,
    borderColor: 'transparent',
    marginRight: 8,
    overflow: 'hidden',
  },
  thumbItemSelected: {
    borderColor: COLORS.terracotta,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  titleSection: {
    marginBottom: SPACING.md,
  },
  productTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    lineHeight: 28,
    marginBottom: 6,
  },
  artisanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  artisanLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  artisanName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracottaDark,
  },
  clusterLocation: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '600',
    marginBottom: 6,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  starsText: {
    color: '#FF9900', // Amazon star gold
    fontSize: 14,
    letterSpacing: 1,
  },
  ratingNumber: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  reviewCount: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  buyBoxCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
    elevation: 3,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  priceCurrency: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    top: 3,
    marginRight: 2,
  },
  priceAmount: {
    fontSize: 30,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  priceDecimal: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    top: 3,
    marginRight: 10,
  },
  wholesaleBadge: {
    backgroundColor: '#FFF3E0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#FFE0B2',
    alignSelf: 'center',
  },
  wholesaleBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#E65100',
  },
  taxInclusive: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 4,
    marginBottom: SPACING.sm,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
  },
  stockStatusRow: {
    marginBottom: SPACING.sm,
  },
  stockStatusText: {
    fontSize: 14,
    fontWeight: '800',
  },
  stockIn: {
    color: COLORS.deepGreen,
  },
  stockOOS: {
    color: '#D9534F',
  },
  orderSpecsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
    alignItems: 'center',
  },
  orderSpecItem: {
    flex: 1,
    alignItems: 'center',
  },
  orderSpecLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
    marginBottom: 2,
  },
  orderSpecValue: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  orderSpecDivider: {
    width: 1,
    height: '70%',
    backgroundColor: COLORS.border,
  },
  artisanActionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  manageBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleStockBtn: {
    backgroundColor: COLORS.creamMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editProductBtn: {
    backgroundColor: COLORS.terracotta,
  },
  manageBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primaryDark,
    marginBottom: SPACING.sm,
  },
  specTable: {
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  specRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: COLORS.surface,
  },
  specRowEven: {
    backgroundColor: '#FAFAF8',
  },
  specKey: {
    width: '42%',
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '700',
  },
  specVal: {
    width: '58%',
    fontSize: 12,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  tagsContainer: {
    marginTop: SPACING.sm,
  },
  tagsLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  tagsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tagText: {
    fontSize: 11,
    color: COLORS.terracottaDark,
    fontWeight: '700',
  },
  descriptionText: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textSecondary,
  },
  storyCard: {
    backgroundColor: '#FAF5EE',
    borderColor: COLORS.terracottaLight,
  },
  storyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  storyHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.terracottaDark,
  },
  listenStoryBtn: {
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  listenStoryBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
  storyText: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textPrimary,
    fontStyle: 'italic',
  },
  storySignature: {
    marginTop: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(200, 90, 50, 0.06)',
    padding: 8,
    borderRadius: RADIUS.md,
  },
  storySignText: {
    fontSize: 12,
    color: COLORS.primaryDark,
    fontWeight: '800',
  },
  storySignSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  footerRow: {
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  footerBackBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  footerBackText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  zoomHintBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  zoomHintText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  fullScreenOverlay: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'space-between',
  },
  fullScreenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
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
  qrCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E8E2D6',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
    gap: 12,
  },
  qrCardLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  qrCardIcon: {
    fontSize: 26,
  },
  qrCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1F2937',
  },
  qrCardSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  qrViewBtn: {
    backgroundColor: COLORS.deepGreen,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  qrViewBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});

