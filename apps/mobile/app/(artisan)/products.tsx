import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Share,
} from 'react-native';
import { router } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { EmptyState } from '@/components/EmptyState';
import { Toast } from '@/components/Toast';

export interface ProductItem {
  id: string;
  title: string;
  title_ta?: string;
  title_hi?: string;
  craft_type: string;
  cluster: string;
  price: number;
  status: 'published' | 'draft' | 'pending_review' | 'out_of_stock' | 'archived';
  stock_qty: number;
  image_icon: string;
  story: string;
  story_ta?: string;
  story_hi?: string;
}

const INITIAL_PRODUCTS: ProductItem[] = [
  {
    id: 'prod-001',
    title: 'Handcrafted Terracotta Kalash Vessel',
    title_hi: 'हस्तनिर्मित टेराकोटा कलश',
    title_ta: 'கைவினை டெரகோட்டா கலசம்',
    craft_type: 'Terracotta Pottery',
    cluster: 'Gorakhpur GI Cluster',
    price: 1850,
    status: 'published',
    stock_qty: 12,
    image_icon: '🏺',
    story: 'Traditional auspicious kalash shaped on potters wheel with pure alluvial black clay from Gorakhpur.',
    story_hi: 'गोरखपुर की प्राकृतिक काली मिट्टी से चाक पर गढ़ा गया पारंपरिक मांगलिक कलश।',
    story_ta: 'கோரக்பூரின் தூய வண்டல் களிமண்ணால் சக்கரத்தில் வடிவமைக்கப்பட்ட மங்களகரமான கலசம்.',
  },
  {
    id: 'prod-002',
    title: 'Terracotta Elephant Idol Sculpture',
    title_hi: 'टेराकोटा हाथी मूर्तिकला',
    title_ta: 'டெரகோட்டா யானை சிற்பம்',
    craft_type: 'Terracotta Figurine',
    cluster: 'Gorakhpur GI Cluster',
    price: 3200,
    status: 'published',
    stock_qty: 4,
    image_icon: '🐘',
    story: 'Decorative artisan elephant figurine with detailed hand engraving and natural kiln firing.',
    story_hi: 'हाथ की बारीक नक्काशी और प्राकृतिक भट्ठी में पकाया गया सजावटी हाथी।',
    story_ta: 'நுணுக்கமான கைவேலைப்பாடு மற்றும் இயற்கை சூளையில் சுடப்பட்ட அலங்கார யானை.',
  },
  {
    id: 'prod-003',
    title: 'Natural Clay Diya Set of 12',
    title_hi: 'मिट्टी का दीया सेट (12 नग)',
    title_ta: 'மண் அகல் விளக்கு தொகுப்பு (12)',
    craft_type: 'Festive Clayware',
    cluster: 'Gorakhpur GI Cluster',
    price: 650,
    status: 'draft',
    stock_qty: 35,
    image_icon: '🪔',
    story: 'Festive pack of 12 artisan clay lamps adorned with organic earth pigments.',
    story_hi: 'प्राकृतिक रंगों से रंगे गए 12 हस्तनिर्मित दीयों का विशेष सेट।',
    story_ta: 'இயற்கை வண்ணங்களால் அலங்கரிக்கப்பட்ட 12 கைவினை அகல் விளக்குகளின் தொகுப்பு.',
  },
  {
    id: 'prod-004',
    title: 'Black Clay Tea Kulhad Set of 6',
    title_hi: 'काली मिट्टी की चाय कुल्हड़ (6 नग)',
    title_ta: 'கருப்பு மண் தேநீர் குவளை (6)',
    craft_type: 'Terracotta Tableware',
    cluster: 'Gorakhpur GI Cluster',
    price: 450,
    status: 'out_of_stock',
    stock_qty: 0,
    image_icon: '☕',
    story: 'Authentic handmade unglazed natural terracotta tea cups.',
    story_hi: 'हाथ से बने शुद्ध मिट्टी के चाय कुल्हड़।',
    story_ta: 'தூய களிமண்ணில் செய்யப்பட்ட பாரம்பரிய கைவினை தேநீர் குவளைகள்.',
  },
];

export default function ArtisanProductsScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const [products, setProducts] = useState<ProductItem[]>(INITIAL_PRODUCTS);
  const [filter, setFilter] = useState<'all' | 'published' | 'draft' | 'out_of_stock'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shareModalItem, setShareModalItem] = useState<ProductItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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
    if (item.status === 'archived') return false;
    if (filter === 'published' && item.status !== 'published') return false;
    if (filter === 'draft' && item.status !== 'draft') return false;
    if (filter === 'out_of_stock' && item.status !== 'out_of_stock' && item.stock_qty > 0) return false;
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

  const handleDuplicate = (item: ProductItem) => {
    speechService.triggerHaptic('medium');
    const newId = 'prod-' + Date.now();
    const copySuffix = selectedLanguage === 'ta' ? ' (நகல்)' : selectedLanguage === 'hi' ? ' (प्रतिलिपि)' : ' (Copy)';
    const duplicated: ProductItem = {
      ...item,
      id: newId,
      title: `${item.title}${copySuffix}`,
      title_hi: item.title_hi ? `${item.title_hi} (प्रतिलिपि)` : undefined,
      title_ta: item.title_ta ? `${item.title_ta} (நகல்)` : undefined,
      status: 'draft',
    };
    setProducts((prev) => [duplicated, ...prev]);
    setToastMessage(
      selectedLanguage === 'ta'
        ? 'தயாரிப்பின் வரைவு நகல் உருவாக்கப்பட்டது! ✓'
        : selectedLanguage === 'hi'
        ? 'उत्पाद की प्रतिलिपि ड्राफ्ट में बनाई गई! ✓'
        : 'Draft copy created successfully! ✓'
    );
  };

  const handleArchive = (id: string) => {
    speechService.triggerHaptic('medium');
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: 'archived' } : p))
    );
    setToastMessage(
      selectedLanguage === 'ta'
        ? 'தயாரிப்பு காப்பகப்படுத்தப்பட்டது! 📦'
        : selectedLanguage === 'hi'
        ? 'उत्पाद संग्रहित कर दिया गया! 📦'
        : 'Product archived! 📦'
    );
  };

  const handleToggleStock = (id: string) => {
    speechService.triggerHaptic('light');
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const isOOS = p.status === 'out_of_stock' || p.stock_qty === 0;
          return {
            ...p,
            status: isOOS ? 'published' : 'out_of_stock',
            stock_qty: isOOS ? 10 : 0,
          };
        }
        return p;
      })
    );
  };

  const handleBulkAction = (action: 'archive' | 'out_of_stock' | 'delete') => {
    speechService.triggerHaptic('medium');
    if (selectedIds.length === 0) return;

    if (action === 'archive') {
      setProducts((prev) =>
        prev.map((p) => (selectedIds.includes(p.id) ? { ...p, status: 'archived' } : p))
      );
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
      setToastMessage(
        selectedLanguage === 'ta'
          ? `${selectedIds.length} பொருட்கள் இருப்பில்லை என மாற்றப்பட்டன ✓`
          : selectedLanguage === 'hi'
          ? `${selectedIds.length} उत्पाद आउट-ऑफ-स्टॉक किए गए ✓`
          : `${selectedIds.length} products marked Out of Stock ✓`
      );
    } else if (action === 'delete') {
      setProducts((prev) => prev.filter((p) => !selectedIds.includes(p.id)));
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
      <View style={styles.filterTabsRow}>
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
              ? `வெளியானது (${products.filter((p) => p.status === 'published').length})`
              : selectedLanguage === 'hi'
              ? `प्रकाशित (${products.filter((p) => p.status === 'published').length})`
              : `Published (${products.filter((p) => p.status === 'published').length})`}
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
            {selectedLanguage === 'ta' ? 'இருப்பில்லை' : selectedLanguage === 'hi' ? 'स्टॉक समाप्त' : 'Out of Stock'}
          </Text>
        </TouchableOpacity>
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
      <FlatList
        key={viewMode}
        data={filteredProducts}
        numColumns={viewMode === 'grid' ? 2 : 1}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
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

              <View style={styles.cardHeaderRow}>
                <View style={styles.iconBox}>
                  <Text style={styles.productIcon}>{item.image_icon}</Text>
                </View>
                <View style={styles.cardHeaderActions}>
                  <TouchableOpacity
                    style={styles.speakerBtn}
                    onPress={() => handleSpeakProduct(item)}
                  >
                    <Text style={styles.speakerIcon}>🔊</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.shareIconBtn}
                    onPress={() => setShareModalItem(item)}
                  >
                    <Text style={styles.shareIcon}>📤</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.productTitle} numberOfLines={2}>
                {title}
              </Text>
              <Text style={styles.clusterTag}>{item.cluster}</Text>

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

              {/* Item Action Buttons Bar */}
              <View style={styles.cardActionRow}>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => router.push('/(artisan)/add-product')}
                >
                  <Text style={styles.actionBtnText}>
                    {selectedLanguage === 'ta' ? '✏️ திருத்து' : selectedLanguage === 'hi' ? '✏️ संपादित' : '✏️ Edit'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleDuplicate(item)}
                >
                  <Text style={styles.actionBtnText}>
                    {selectedLanguage === 'ta' ? '📑 நகல்' : selectedLanguage === 'hi' ? '📑 प्रतिलिपि' : '📑 Copy'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleToggleStock(item.id)}
                >
                  <Text style={styles.actionBtnText}>
                    {item.status === 'out_of_stock'
                      ? (selectedLanguage === 'ta' ? '🟢 இருப்பு சேர்' : selectedLanguage === 'hi' ? '🟢 स्टॉक जोड़ें' : '🟢 Add Stock')
                      : (selectedLanguage === 'ta' ? '🔴 இருப்பு 0' : selectedLanguage === 'hi' ? '🔴 स्टॉक 0' : '🔴 Set Zero')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleArchive(item.id)}
                >
                  <Text style={styles.actionBtnText}>📦</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />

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
                <Text style={styles.sharePreviewIcon}>{shareModalItem.image_icon}</Text>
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
  },
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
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
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: '#FAF6F0',
    justifyContent: 'center',
    alignItems: 'center',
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
    gap: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F0ECE4',
  },
  actionBtn: {
    backgroundColor: '#FAF6F0',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  actionBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.text,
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
