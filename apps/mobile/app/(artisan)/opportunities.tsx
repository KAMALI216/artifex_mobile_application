import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { catalogService } from '@/services/catalog';

interface OpportunityItem {
  id: string;
  title_en: string;
  title_hi: string;
  title_ta?: string;
  kind: 'scheme' | 'exhibition' | 'marketplace';
  url?: string;
  region?: string;
  deadline?: string;
}

const DEFAULT_OPPORTUNITIES: OpportunityItem[] = [
  {
    id: 'opp-1',
    title_en: 'PM Vishwakarma Scheme - Modern Tool-Kit & Working Capital Grant',
    title_hi: 'प्रधानमंत्री विश्वकर्मा योजना - आधुनिक टूल-किट व कार्यशील पूंजी अनुदान',
    title_ta: 'பிரதமர் விஸ்வகர்மா திட்டம் - நவீன உபகரணங்கள் மற்றும் மூலதன மானியம்',
    kind: 'scheme',
    url: 'https://pmvishwakarma.gov.in',
    region: 'Pan-India',
    deadline: '31 March 2027',
  },
  {
    id: 'opp-2',
    title_en: 'Surajkund International Crafts Mela B2B Pavilion 2027',
    title_hi: 'सूरजकुंड अंतर्राष्ट्रीय शिल्प मेला 2027 - कारीगर स्टॉल आवंटन',
    title_ta: 'சூரஜ்குண்ட் சர்வதேச கைவினை மேளா 2027 - அரங்கு ஒதுக்கீடு',
    kind: 'exhibition',
    url: 'https://haryanatourism.gov.in/surajkund',
    region: 'Faridabad, Haryana',
    deadline: '15 February 2027',
  },
  {
    id: 'opp-3',
    title_en: 'ONDC Artisan Direct-to-Consumer Digital Corridor',
    title_hi: 'ओएनडीसी कारीगर प्रत्यक्ष डिजिटल बाज़ार - शून्य कमीशन बिक्री',
    title_ta: 'ONDC கைவினைஞர் நேரடி டிஜிட்டல் சந்தை - பூஜ்ஜிய கமிஷன் விற்பனை',
    kind: 'marketplace',
    url: 'https://ondc.org/initiatives/artisans',
    region: 'Pan-India',
    deadline: 'Ongoing',
  },
];

export default function ArtisanOpportunitiesScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const [filter, setFilter] = useState<'all' | 'scheme' | 'exhibition' | 'marketplace'>('all');
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>(DEFAULT_OPPORTUNITIES);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function fetchOpportunities() {
      setLoading(true);
      try {
        const res = await catalogService.getOpportunities();
        if (res.success && res.data && res.data.length > 0) {
          setOpportunities(res.data);
        }
      } catch {
        // Fall back to default seeded items
      } finally {
        setLoading(false);
      }
    }
    fetchOpportunities();
  }, []);

  const filtered = opportunities.filter((item) => {
    if (filter === 'all') return true;
    return item.kind === filter;
  });

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'அரசு திட்டங்கள், கண்காட்சிகள் மற்றும் சந்தை வாய்ப்புகளுடன் இணைக்கவும்.'
      : selectedLanguage === 'hi'
      ? 'अवसरों से जुड़ें: सरकारी योजनाएं, हस्तशिल्प प्रदर्शनियां और डिजिटल बाज़ार। अनुदान और स्टॉल आवेदन यहाँ देखें।'
      : 'Connect with craft opportunities: government schemes, exhibitions, and digital marketplaces.';

  const handleOpenUrl = (url?: string) => {
    speechService.triggerHaptic('light');
    if (url) {
      Linking.openURL(url).catch(() => {});
    }
  };

  const getOppTitle = (item: OpportunityItem) => {
    if (selectedLanguage === 'ta') return item.title_ta || item.title_en;
    if (selectedLanguage === 'hi') return item.title_hi || item.title_en;
    return item.title_en;
  };

  const handleSpeakOpportunity = (item: OpportunityItem) => {
    speechService.triggerHaptic('light');
    const title = getOppTitle(item);
    const speech =
      selectedLanguage === 'ta'
        ? `${title}. பகுதி: ${item.region || 'இந்தியா'}. கடைசி தேதி: ${item.deadline || 'செயலில்'}.`
        : selectedLanguage === 'hi'
        ? `${title}. क्षेत्र: ${item.region || 'भारत'}. अंतिम तिथि: ${item.deadline || 'सक्रिय'}.`
        : `${title}. Region: ${item.region || 'Pan-India'}. Deadline: ${item.deadline || 'Ongoing'}.`;
    speechService.speak(speech, selectedLanguage);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Header */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.screenTitle}>
            {selectedLanguage === 'ta' ? 'வாய்ப்புகளுடன் இணைக்கவும்' : selectedLanguage === 'hi' ? 'अवसरों से जुड़ें' : 'Artisan Opportunities'}
          </Text>
          <Text style={styles.screenSub}>
            {selectedLanguage === 'ta'
              ? 'அரசு திட்டங்கள் மற்றும் சர்வதேச சந்தைகள்'
              : selectedLanguage === 'hi'
              ? 'सरकारी योजनाएं, अनुदान, और प्रमुख शिल्प प्रदर्शनियां'
              : 'Government schemes, grants, and international craft fairs'}
          </Text>
        </View>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Filter Chips */}
      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterChipText, filter === 'all' && styles.filterChipTextActive]}>
            {selectedLanguage === 'ta' ? `அனைத்தும் (${opportunities.length})` : selectedLanguage === 'hi' ? `सभी (${opportunities.length})` : `All (${opportunities.length})`}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, filter === 'scheme' && styles.filterChipActive]}
          onPress={() => setFilter('scheme')}
        >
          <Text style={[styles.filterChipText, filter === 'scheme' && styles.filterChipTextActive]}>
            {selectedLanguage === 'ta' ? '🏛️ திட்டங்கள்' : selectedLanguage === 'hi' ? '🏛️ योजनाएं' : '🏛️ Schemes'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, filter === 'exhibition' && styles.filterChipActive]}
          onPress={() => setFilter('exhibition')}
        >
          <Text style={[styles.filterChipText, filter === 'exhibition' && styles.filterChipTextActive]}>
            {selectedLanguage === 'ta' ? '🎪 கண்காட்சிகள்' : selectedLanguage === 'hi' ? '🎪 मेले' : '🎪 Fairs'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, filter === 'marketplace' && styles.filterChipActive]}
          onPress={() => setFilter('marketplace')}
        >
          <Text style={[styles.filterChipText, filter === 'marketplace' && styles.filterChipTextActive]}>
            {selectedLanguage === 'ta' ? '🌐 டிஜிட்டல் சந்தை' : selectedLanguage === 'hi' ? '🌐 डिजिटल बाज़ार' : '🌐 ONDC Market'}
          </Text>
        </TouchableOpacity>
      </View>

      {loading && <ActivityIndicator color={COLORS.terracotta} style={{ marginVertical: 20 }} />}

      {/* Opportunity Cards */}
      {filtered.map((item) => (
        <View key={item.id} style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.kindBadge}>
              <Text style={styles.kindBadgeText}>
                {item.kind === 'scheme'
                  ? (selectedLanguage === 'ta' ? '🏛️ அரசு திட்டம்' : selectedLanguage === 'hi' ? '🏛️ सरकारी योजना' : '🏛️ Govt Scheme')
                  : item.kind === 'exhibition'
                  ? (selectedLanguage === 'ta' ? '🎪 கைவினை கண்காட்சி' : selectedLanguage === 'hi' ? '🎪 शिल्प प्रदर्शनी' : '🎪 Craft Fair')
                  : (selectedLanguage === 'ta' ? '🌐 டிஜிட்டல் சந்தை' : selectedLanguage === 'hi' ? '🌐 डिजिटल बाज़ार' : '🌐 Digital Market')}
              </Text>
            </View>
            <TouchableOpacity onPress={() => handleSpeakOpportunity(item)} style={styles.listenBtn}>
              <Text style={styles.listenBtnText}>
                {selectedLanguage === 'ta' ? '🔊 கேட்க' : selectedLanguage === 'hi' ? '🔊 सुनें' : '🔊 Listen'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.title}>
            {getOppTitle(item)}
          </Text>

          <View style={styles.metaRow}>
            <Text style={styles.metaText}>📍 {item.region || 'Pan-India'}</Text>
            <Text style={styles.metaText}>
              {selectedLanguage === 'ta' ? '⏳ கடைசி தேதி: ' : selectedLanguage === 'hi' ? '⏳ अंतिम तिथि: ' : '⏳ Deadline: '}
              {item.deadline || (selectedLanguage === 'ta' ? 'செயலில்' : selectedLanguage === 'hi' ? 'सक्रिय' : 'Active')}
            </Text>
          </View>

          <TouchableOpacity style={styles.applyBtn} onPress={() => handleOpenUrl(item.url)}>
            <Text style={styles.applyBtnText}>
              {selectedLanguage === 'ta' ? 'விவரங்களைக் காண்க & விண்ணப்பிக்கவும் →' : selectedLanguage === 'hi' ? 'विवरण देखें व आवेदन करें →' : 'View Details & Apply →'}
            </Text>
          </TouchableOpacity>
        </View>
      ))}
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
  screenTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  screenSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: SPACING.md,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracotta,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  filterChipTextActive: {
    color: '#FFF',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  kindBadge: {
    backgroundColor: '#F5EBE1',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  kindBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  listenBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    backgroundColor: '#E8F5E9',
  },
  listenBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primaryDark,
    lineHeight: 22,
    marginBottom: 8,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F0ECE4',
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  applyBtn: {
    backgroundColor: COLORS.terracotta,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  applyBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFF',
  },
});
