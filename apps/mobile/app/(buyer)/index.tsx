import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';

interface CatalogCraft {
  id: string;
  title: string;
  title_ta?: string;
  title_hi?: string;
  artisanName: string;
  artisanName_ta?: string;
  artisanName_hi?: string;
  cluster: string;
  price: number;
  minOrderQty: number;
  icon: string;
  giCertified: boolean;
}

const DISCOVERY_CRAFTS: CatalogCraft[] = [
  {
    id: 'disc-1',
    title: 'Madhubani Kohbar Hand-Painted Canvas',
    title_hi: 'मधुबनी कोहबर पेंटिंग',
    title_ta: 'மதுபனி கோக்பர் கைவினை ஓவியம்',
    artisanName: 'Sita Devi',
    artisanName_hi: 'सीता देवी',
    artisanName_ta: 'சீதா தேவி',
    cluster: 'Madhubani, Bihar',
    price: 4500,
    minOrderQty: 5,
    icon: '🎨',
    giCertified: true,
  },
  {
    id: 'disc-2',
    title: 'Channapatna Lacquer Wooden Toys Set',
    title_hi: 'चन्नापटना लाख के लकड़ी के खिलौने',
    title_ta: 'சன்னபட்னா மர பொம்மைகள்',
    artisanName: 'Manjunath K',
    artisanName_hi: 'मंजूनाथ के',
    artisanName_ta: 'மஞ்சுநாத் கே',
    cluster: 'Channapatna, Karnataka',
    price: 1200,
    minOrderQty: 20,
    icon: '🪵',
    giCertified: true,
  },
  {
    id: 'disc-3',
    title: 'Handcrafted Terracotta Auspicious Kalash',
    title_hi: 'टेराकोटा पारंपरिक नक्काशीदार कलश',
    title_ta: 'பாரம்பரிய கைவினை டெரகோட்டா கலசம்',
    artisanName: 'Rameshwar Kumar',
    artisanName_hi: 'रामेश्वर कुमार',
    artisanName_ta: 'ராமேஸ்வர் குமார்',
    cluster: 'Gorakhpur, UP',
    price: 1850,
    minOrderQty: 10,
    icon: '🏺',
    giCertified: true,
  },
  {
    id: 'disc-4',
    title: 'Kanchipuram Pure Zari Silk Saree',
    title_hi: 'कांचीपुरम शुद्ध रेशम साड़ी',
    title_ta: 'காஞ்சிபுரம் தூய ஜரிகை பட்டுப் புடவை',
    artisanName: 'Subramaniam Iyengar',
    artisanName_hi: 'सुब्रमण्यम अय्यंगार',
    artisanName_ta: 'சுப்பிரமணியம் அய்யங்கார்',
    cluster: 'Kanchipuram, Tamil Nadu',
    price: 16500,
    minOrderQty: 2,
    icon: '🧵',
    giCertified: true,
  },
];

export default function BuyerDiscoverScreen() {
  const { t } = useTranslation(['buyer', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const [search, setSearch] = useState('');
  const [selectedCluster, setSelectedCluster] = useState<string>('all');

  const getItemTitle = (item: CatalogCraft) => {
    if (selectedLanguage === 'ta') return item.title_ta || item.title;
    if (selectedLanguage === 'hi') return item.title_hi || item.title;
    return item.title;
  };

  const getItemArtisan = (item: CatalogCraft) => {
    if (selectedLanguage === 'ta') return item.artisanName_ta || item.artisanName;
    if (selectedLanguage === 'hi') return item.artisanName_hi || item.artisanName;
    return item.artisanName;
  };

  const filtered = DISCOVERY_CRAFTS.filter((item) => {
    const curTitle = getItemTitle(item).toLowerCase();
    const curArtisan = getItemArtisan(item).toLowerCase();
    const q = search.toLowerCase();
    const matchesSearch =
      curTitle.includes(q) ||
      curArtisan.includes(q) ||
      item.cluster.toLowerCase().includes(q);
    if (selectedCluster === 'all') return matchesSearch;
    return matchesSearch && item.cluster.includes(selectedCluster);
  });

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'உண்மையான புவியியல் குறியீடு (GI Tag) சான்றளிக்கப்பட்ட கைவினைப் பொருட்களை நேரடியாக ஆராய்ந்து வாங்கவும்.'
      : selectedLanguage === 'hi'
      ? 'प्रामाणिक जीआई प्रमाणित शिल्पों की खोज करें। सीधे शिल्पकारों से थोक भाव में खरीदने के लिए उत्पादों को चुनें।'
      : 'Explore authentic GI-certified crafts sourced directly from makers at fair wholesale prices.';

  const handleSpeakItem = (item: CatalogCraft) => {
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
        </View>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Cluster Filters */}
      <View style={styles.clustersRow}>
        {[
          { key: 'all', label: selectedLanguage === 'ta' ? 'அனைத்தும்' : selectedLanguage === 'hi' ? 'सभी क्लस्टर' : 'All Clusters' },
          { key: 'Gorakhpur', label: selectedLanguage === 'ta' ? 'கோரக்பூர்' : selectedLanguage === 'hi' ? 'गोरखपुर' : 'Gorakhpur' },
          { key: 'Madhubani', label: selectedLanguage === 'ta' ? 'மதுபனி' : selectedLanguage === 'hi' ? 'मधुबनी' : 'Madhubani' },
          { key: 'Channapatna', label: selectedLanguage === 'ta' ? 'சன்னபட்னா' : selectedLanguage === 'hi' ? 'चन्नापटना' : 'Channapatna' },
          { key: 'Kanchipuram', label: selectedLanguage === 'ta' ? 'காஞ்சிபுரம்' : selectedLanguage === 'hi' ? 'कांचीपुरम' : 'Kanchipuram' },
        ].map((c) => (
          <TouchableOpacity
            key={c.key}
            style={[styles.clusterChip, selectedCluster === c.key && styles.clusterChipActive]}
            onPress={() => setSelectedCluster(c.key)}
          >
            <Text
              style={[
                styles.clusterChipText,
                selectedCluster === c.key && styles.clusterChipTextActive,
              ]}
            >
              {c.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Craft Cards List */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const title = getItemTitle(item);
          const artisan = getItemArtisan(item);

          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.iconCircle}>
                  <Text style={styles.icon}>{item.icon}</Text>
                </View>
                <View style={styles.headerInfo}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title}>{title}</Text>
                    <TouchableOpacity
                      style={styles.speakerBtn}
                      onPress={() => handleSpeakItem(item)}
                      accessibilityLabel="Speak craft item details"
                    >
                      <Text style={styles.speakerIcon}>🔊</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.artisanName}>
                    {selectedLanguage === 'ta' ? 'கைவினைஞர்: ' : selectedLanguage === 'hi' ? 'शिल्पकार: ' : 'Artisan: '}
                    {artisan}
                  </Text>
                  <Text style={styles.clusterName}>{item.cluster}</Text>
                </View>
              </View>

              <View style={styles.cardFooter}>
                <View>
                  <Text style={styles.priceLabel}>
                    {selectedLanguage === 'ta' ? 'மொத்த விலை' : selectedLanguage === 'hi' ? 'थोक मूल्य' : 'Wholesale Price'}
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
                      MOQ: {item.minOrderQty} {selectedLanguage === 'ta' ? 'அலகுகள்' : selectedLanguage === 'hi' ? 'नग' : 'units'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          );
        }}
      />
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
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  clustersRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.xs,
    backgroundColor: COLORS.surface,
  },
  clusterChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.creamMuted,
  },
  clusterChipActive: {
    backgroundColor: COLORS.deepGreen,
  },
  clusterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  clusterChipTextActive: {
    color: COLORS.textInverse,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.md,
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
    width: 60,
    height: 60,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  icon: {
    fontSize: 30,
  },
  headerInfo: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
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
    marginTop: 2,
  },
  clusterName: {
    fontSize: 12,
    color: COLORS.textMuted,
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
    fontSize: 18,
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
});
