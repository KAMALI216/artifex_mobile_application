import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Button } from '@/components/Button';

interface RFQItem {
  id: string;
  rfqNumber: string;
  title: string;
  cluster: string;
  quantity: number;
  targetBudget: number;
  quotesReceived: number;
  status: 'open' | 'quoted' | 'accepted';
  createdAt: string;
}

export default function BuyerRFQsScreen() {
  const { t } = useTranslation(['buyer', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';

  const initialRfqs: RFQItem[] = [
    {
      id: 'rfq-201',
      rfqNumber: '#RFQ-592',
      title:
        selectedLanguage === 'ta'
          ? 'மொத்த ஆர்டர்: கைவினை டெரகோட்டா கலசம்'
          : selectedLanguage === 'hi'
          ? 'थोक ऑर्डर: हस्तनिर्मित टेराकोटा कलश'
          : 'Bulk RFQ: Handcrafted Terracotta Kalash',
      cluster:
        selectedLanguage === 'ta'
          ? 'கோரக்பூர் டெரகோட்டா கிளஸ்டர்'
          : selectedLanguage === 'hi'
          ? 'गोरखपुर टेराकोटा क्लस्टर'
          : 'Gorakhpur Terracotta Cluster',
      quantity: 50,
      targetBudget: 75000,
      quotesReceived: 3,
      status: 'quoted',
      createdAt: '22 Nov 2026',
    },
    {
      id: 'rfq-202',
      rfqNumber: '#RFQ-590',
      title:
        selectedLanguage === 'ta'
          ? 'மதுபனி கைவினை சுவர் பலகைகள் (10 தொகுப்பு)'
          : selectedLanguage === 'hi'
          ? 'मधुबनी हस्तनिर्मित दीवार पैनल (10 सेट)'
          : 'Madhubani Handcrafted Wall Panels (Set of 10)',
      cluster:
        selectedLanguage === 'ta'
          ? 'மதுபனி ஓவியக் கிளஸ்டர்'
          : selectedLanguage === 'hi'
          ? 'मधुबनी पेंटिंग क्लस्टर'
          : 'Madhubani Painting Cluster',
      quantity: 10,
      targetBudget: 40000,
      quotesReceived: 1,
      status: 'open',
      createdAt: '18 Nov 2026',
    },
  ];

  const [rfqs] = useState<RFQItem[]>(initialRfqs);

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'மொத்த விலைப்புள்ளி கோரிக்கைகள். கைவினைஞர்களிடமிருந்து பெறப்பட்ட மேற்கோள்களை இங்கே பார்வையிட்டு ஏற்றுக்கொள்ளலாம்.'
      : selectedLanguage === 'hi'
      ? 'थोक मांग एवं कोटेशन। यहाँ आप सीधे प्रमाणित कारीगर क्लस्टर से थोक मांग भेज सकते हैं और उनके कोटेशन स्वीकार कर सकते हैं।'
      : 'Wholesale Requests for Quotation (RFQs). Review direct quotes from GI-certified artisan clusters.';

  const handleSpeakRFQ = (item: RFQItem) => {
    speechService.triggerHaptic('light');
    const speech =
      selectedLanguage === 'ta'
        ? `${item.title}. அளவு: ${item.quantity}. பட்ஜெட்: ₹${item.targetBudget}. ${item.quotesReceived} மேற்கோள்கள் வந்துள்ளன.`
        : selectedLanguage === 'hi'
        ? `${item.title}. मात्रा: ${item.quantity} नग. कुल बजट: ₹${item.targetBudget}. कारीगरों से ${item.quotesReceived} कोटेशन प्राप्त हुए हैं.`
        : `${item.title}. Quantity: ${item.quantity} units. Target budget: ₹${item.targetBudget}. Received ${item.quotesReceived} artisan bids.`;
    speechService.speak(speech, selectedLanguage);
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.headerTitleCol}>
          <Text style={styles.headingTitle}>{t('postRfq', { ns: 'buyer' })}</Text>
          <Text style={styles.headingDesc}>{t('rfqSubtitle', { ns: 'buyer' })}</Text>
        </View>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      <View style={styles.actionRow}>
        <Button
          title={
            selectedLanguage === 'ta'
              ? 'புதிய மொத்த RFQ உருவாக்கு ➕'
              : selectedLanguage === 'hi'
              ? 'नया थोक RFQ बनाएं ➕'
              : 'Create Bulk RFQ ➕'
          }
          variant="primary"
          size="medium"
          onPress={() => {
            speechService.triggerHaptic('medium');
            const openMsg =
              selectedLanguage === 'ta'
                ? 'புதிய மொத்த விலைப்புள்ளி படிவம் திறக்கப்படுகிறது'
                : selectedLanguage === 'hi'
                ? 'नया थोक मांग फॉर्म खोला जा रहा है'
                : 'Opening new bulk RFQ form';
            speechService.speak(openMsg, selectedLanguage);
          }}
          accessibilityLabel="Create new bulk RFQ"
        />
      </View>

      <FlatList
        data={rfqs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={styles.rfqCard}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.rfqNum}>{item.rfqNumber}</Text>
                <Text style={styles.title}>{item.title}</Text>
              </View>
              <TouchableOpacity
                style={styles.speakerBtn}
                onPress={() => handleSpeakRFQ(item)}
                accessibilityLabel="Speak RFQ details"
              >
                <Text style={styles.speakerIcon}>🔊</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.clusterText}>
              {selectedLanguage === 'ta' ? '📍 கிளஸ்டர்: ' : selectedLanguage === 'hi' ? '📍 क्लस्टर: ' : '📍 Cluster: '}
              {item.cluster}
            </Text>

            <View style={styles.metaRow}>
              <View>
                <Text style={styles.metaLabel}>
                  {selectedLanguage === 'ta' ? 'அளவு' : selectedLanguage === 'hi' ? 'मात्रा' : 'Volume'}
                </Text>
                <Text style={styles.metaVal}>
                  {item.quantity} {selectedLanguage === 'ta' ? 'அலகுகள்' : selectedLanguage === 'hi' ? 'नग' : 'units'}
                </Text>
              </View>
              <View>
                <Text style={styles.metaLabel}>
                  {selectedLanguage === 'ta' ? 'மதிப்பீட்டு பட்ஜெட்' : selectedLanguage === 'hi' ? 'अनुमानित बजट' : 'Target Budget'}
                </Text>
                <Text style={styles.metaVal}>
                  {formatCurrency(item.targetBudget, selectedLanguage)}
                </Text>
              </View>
              <View>
                <Text style={styles.metaLabel}>
                  {selectedLanguage === 'ta' ? 'மேற்கோள்கள்' : selectedLanguage === 'hi' ? 'प्राप्त कोटेशन' : 'Bids'}
                </Text>
                <Text style={[styles.metaVal, styles.quotesHighlight]}>
                  {item.quotesReceived} {selectedLanguage === 'ta' ? 'மேற்கோள்' : selectedLanguage === 'hi' ? 'बोलियां' : 'Quotes'}
                </Text>
              </View>
            </View>

            <View style={styles.cardFooter}>
              <View
                style={[
                  styles.statusBadge,
                  item.status === 'quoted' ? styles.badgeQuoted : styles.badgeOpen,
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    item.status === 'quoted' ? styles.statusQuotedText : styles.statusOpenText,
                  ]}
                >
                  {item.status === 'quoted'
                    ? (selectedLanguage === 'ta' ? '✓ மேற்கோள் பெறப்பட்டது' : selectedLanguage === 'hi' ? '✓ कोटेशन प्राप्त' : '✓ Quotes Received')
                    : (selectedLanguage === 'ta' ? '⏳ கிளஸ்டருக்கு அனுப்பப்பட்டது' : selectedLanguage === 'hi' ? '⏳ क्लस्टर को भेजा गया' : '⏳ Dispatched to Cluster')}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.viewQuotesBtn}
                onPress={() => {
                  speechService.triggerHaptic('light');
                  const quoteSpeech =
                    selectedLanguage === 'ta'
                      ? 'மேற்கோள் விவரங்கள்: 3 கைவினைஞர்கள் ஒரு யூனிட்டுக்கு ₹1,450 என விலை நிர்ணயித்துள்ளனர்.'
                      : selectedLanguage === 'hi'
                      ? 'कोटेशन विवरण: 3 कारीगरों ने ₹1,450 प्रति नग की दर से बोली लगाई है।'
                      : 'Quote details: 3 cluster artisans offered bids at ₹1,450 per unit.';
                  speechService.speak(quoteSpeech, selectedLanguage);
                }}
              >
                <Text style={styles.viewQuotesText}>
                  {selectedLanguage === 'ta' ? 'மேற்கோள்களைக் காண்க →' : selectedLanguage === 'hi' ? 'कोटेशन देखें →' : 'View Quotes →'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitleCol: {
    flex: 1,
  },
  headingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  headingDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  actionRow: {
    padding: SPACING.md,
    backgroundColor: COLORS.surfaceRaised,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  rfqCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  rfqNum: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  speakerBtn: {
    padding: 4,
  },
  speakerIcon: {
    fontSize: 18,
  },
  clusterText: {
    fontSize: 13,
    color: COLORS.terracottaDark,
    fontWeight: '600',
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginVertical: SPACING.sm,
  },
  metaLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  metaVal: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  quotesHighlight: {
    color: COLORS.deepGreen,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  badgeQuoted: {
    backgroundColor: COLORS.greenSurface,
  },
  badgeOpen: {
    backgroundColor: COLORS.creamMuted,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusQuotedText: {
    color: COLORS.deepGreen,
  },
  statusOpenText: {
    color: COLORS.textSecondary,
  },
  viewQuotesBtn: {
    paddingVertical: 4,
    paddingHorizontal: SPACING.sm,
  },
  viewQuotesText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
});
