import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Toast } from '@/components/Toast';

interface VerificationItem {
  id: string;
  artisanName: string;
  cluster: string;
  craftType: string;
  giCertNumber: string;
  submittedAt: string;
}

export default function AdminScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  
  const initialVerifications: VerificationItem[] = [
    {
      id: 'ver-01',
      artisanName: selectedLanguage === 'ta' ? 'தேவகி நந்தன்' : selectedLanguage === 'hi' ? 'देवकी नंदन' : 'Devki Nandan',
      cluster: selectedLanguage === 'ta' ? 'கோரக்பூர் டெரகோட்டா கிளஸ்டர், உ.பி' : selectedLanguage === 'hi' ? 'गोरखपुर टेराकोटा क्लस्टर, उप्र' : 'Gorakhpur Terracotta Cluster, UP',
      craftType: 'Terracotta Sculpting',
      giCertNumber: 'GI-APPL-7489',
      submittedAt: selectedLanguage === 'ta' ? 'இன்று, 09:15 AM' : selectedLanguage === 'hi' ? 'आज, 09:15 AM' : 'Today, 09:15 AM',
    },
    {
      id: 'ver-02',
      artisanName: selectedLanguage === 'ta' ? 'கலாவதி தேவி' : selectedLanguage === 'hi' ? 'कलावती देवी' : 'Kalawati Devi',
      cluster: selectedLanguage === 'ta' ? 'மதுபனி ஓவியக் கிளஸ்டர், பீகார்' : selectedLanguage === 'hi' ? 'मधुबनी चित्रकला क्लस्टर, बिहार' : 'Madhubani Painting Cluster, Bihar',
      craftType: 'Madhubani Hand Painting',
      giCertNumber: 'GI-APPL-6211',
      submittedAt: selectedLanguage === 'ta' ? 'நேற்று' : selectedLanguage === 'hi' ? 'कल' : 'Yesterday',
    },
  ];

  const [items, setItems] = useState<VerificationItem[]>(initialVerifications);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'நிர்வாக கன்சோல். ஜிஐ சான்றிதழ் சரிபார்ப்பு மற்றும் தளம் சார்ந்த அளவீடுகளை இங்கே கண்காணிக்கலாம்.'
      : selectedLanguage === 'hi'
      ? 'प्रशासक डैशबोर्ड। यहाँ आप जीआई-टैग कारीगर सत्यापन कतार, एआई मॉडल प्रदर्शन मेट्रिक्स, और क्लस्टर स्वास्थ्य देख सकते हैं।'
      : 'Admin Console. View GI verification queue, AI telemetry metrics, and platform health.';

  const handleApprove = (id: string, name: string) => {
    speechService.triggerHaptic('success');
    setItems((prev) => prev.filter((i) => i.id !== id));
    setToastMessage(
      selectedLanguage === 'ta'
        ? `${name} ஜிஐ சரிபார்ப்பு அங்கீகரிக்கப்பட்டது! ✓`
        : selectedLanguage === 'hi'
        ? `${name} का जीआई सत्यापन स्वीकृत हो गया! ✓`
        : `${name}'s GI certification approved! ✓`
    );
  };

  const handleReject = (id: string, name: string) => {
    speechService.triggerHaptic('warning');
    setItems((prev) => prev.filter((i) => i.id !== id));
    setToastMessage(
      selectedLanguage === 'ta'
        ? `${name} விண்ணப்பம் மறுபரிசீலனைக்கு அனுப்பப்பட்டது.`
        : selectedLanguage === 'hi'
        ? `${name} का आवेदन अस्वीकृत/संशोधन हेतु भेजा गया।`
        : `${name}'s application returned for revision.`
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {toastMessage && (
        <Toast
          message={toastMessage}
          type="info"
          onDismiss={() => setToastMessage(null)}
        />
      )}

      <View style={styles.topBar}>
        <Text style={styles.badge}>
          {selectedLanguage === 'ta' ? '🛡️ ஆர்டிஃபெக்ஸ் முதன்மை நிர்வாகி' : selectedLanguage === 'hi' ? '🛡️ आर्टिफ़ेक्स सुपर एडमिन' : '🛡️ Artifex Super Admin'}
        </Text>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* High-level Platform Metrics */}
      <View style={styles.metricsGrid}>
        <View style={styles.metricCard}>
          <Text style={styles.metricVal}>1,420</Text>
          <Text style={styles.metricLabel}>
            {selectedLanguage === 'ta' ? 'சரிபார்க்கப்பட்ட கலைஞர்கள்' : selectedLanguage === 'hi' ? 'सत्यापित कारीगर' : 'Verified Artisans'}
          </Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricVal}>34</Text>
          <Text style={styles.metricLabel}>
            {selectedLanguage === 'ta' ? 'செயலில் உள்ள GI கிளஸ்டர்கள்' : selectedLanguage === 'hi' ? 'सक्रिय GI क्लस्टर्स' : 'Active GI Clusters'}
          </Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={[styles.metricVal, { color: COLORS.deepGreen }]}>₹1.48 Cr</Text>
          <Text style={styles.metricLabel}>
            {selectedLanguage === 'ta' ? 'மொத்த வர்த்தக மதிப்பு' : selectedLanguage === 'hi' ? 'कुल व्यापार वॉल्यूम' : 'Total Trade Volume'}
          </Text>
        </View>
      </View>

      {/* AI Model Health Telemetry */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {selectedLanguage === 'ta' ? '✨ AI மாதிரி தர அளவீடுகள்' : selectedLanguage === 'hi' ? '✨ AI मॉडल गुणवत्ता टेलीमेट्री' : '✨ AI Model Quality Telemetry'}
        </Text>
        <View style={styles.telemetryRow}>
          <Text style={styles.telemetryLabel}>
            {selectedLanguage === 'ta' ? 'பட மேம்பாட்டு SSIM மதிப்பீடு:' : selectedLanguage === 'hi' ? 'इमेज सुधार SSIM स्कोर:' : 'Image Enhancement SSIM:'}
          </Text>
          <Text style={styles.telemetryVal}>
            {selectedLanguage === 'ta' ? '0.94 / 1.0 (சிறந்தது)' : selectedLanguage === 'hi' ? '0.94 / 1.0 (उत्कृष्ट)' : '0.94 / 1.0 (Optimal)'}
          </Text>
        </View>
        <View style={styles.telemetryRow}>
          <Text style={styles.telemetryLabel}>
            {selectedLanguage === 'ta' ? 'இந்திய ASR சொல் பிழை விகிதம் (WER):' : selectedLanguage === 'hi' ? 'भारतीय ASR शब्द त्रुटि दर (WER):' : 'Indic ASR Word Error Rate (WER):'}
          </Text>
          <Text style={styles.telemetryVal}>
            {selectedLanguage === 'ta' ? '7.8% (தரத்தை விட சிறந்தது)' : selectedLanguage === 'hi' ? '7.8% (मानक से बेहतर)' : '7.8% (Industry Benchmark)'}
          </Text>
        </View>
        <View style={styles.telemetryRow}>
          <Text style={styles.telemetryLabel}>
            {selectedLanguage === 'ta' ? 'பன்மொழி மொழிபெயர்ப்பு BLEU மதிப்பீடு:' : selectedLanguage === 'hi' ? 'बहुभाषी अनुवाद BLEU स्कोर:' : 'Multilingual Translation BLEU:'}
          </Text>
          <Text style={styles.telemetryVal}>38.4</Text>
        </View>
      </View>

      {/* Artisan Verification Queue */}
      <Text style={styles.sectionHeading}>
        {selectedLanguage === 'ta'
          ? `கைவினைஞர் ஜிஐ சரிபார்ப்பு வரிசை (${items.length} நிலுவையில்)`
          : selectedLanguage === 'hi'
          ? `कारीगर जीआई सत्यापन कतार (${items.length} लंबित)`
          : `Artisan GI Verification Queue (${items.length} Pending)`}
      </Text>

      {items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {selectedLanguage === 'ta' ? '✓ அனைத்து சரிபார்ப்பு விண்ணப்பங்களும் முடிவடைந்தன!' : selectedLanguage === 'hi' ? '✓ सभी सत्यापन आवेदन पूरे हो चुके हैं!' : '✓ All verification requests completed!'}
          </Text>
        </View>
      ) : (
        items.map((item) => (
          <View key={item.id} style={styles.verCard}>
            <View style={styles.verHeader}>
              <View>
                <Text style={styles.artisanName}>{item.artisanName}</Text>
                <Text style={styles.clusterText}>{item.cluster}</Text>
              </View>
              <Text style={styles.timeBadge}>{item.submittedAt}</Text>
            </View>

            <View style={styles.certBox}>
              <Text style={styles.certLabel}>
                {selectedLanguage === 'ta' ? 'சான்றிதழ்: ' : selectedLanguage === 'hi' ? 'प्रमाणपत्र: ' : 'Certificate: '}
                {item.giCertNumber}
              </Text>
              <Text style={styles.craftLabel}>
                {selectedLanguage === 'ta' ? 'கைவினை: ' : selectedLanguage === 'hi' ? 'कला: ' : 'Craft: '}
                {item.craftType}
              </Text>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.rejectBtn}
                onPress={() => handleReject(item.id, item.artisanName)}
                accessibilityLabel="Reject verification"
              >
                <Text style={styles.rejectText}>
                  {selectedLanguage === 'ta' ? '✕ நிராகரி' : selectedLanguage === 'hi' ? '✕ अस्वीकार' : '✕ Reject'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.approveBtn}
                onPress={() => handleApprove(item.id, item.artisanName)}
                accessibilityLabel="Approve verification"
              >
                <Text style={styles.approveText}>
                  {selectedLanguage === 'ta' ? '✓ அங்கீகரி' : selectedLanguage === 'hi' ? '✓ स्वीकृत करें' : '✓ Approve'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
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
  badge: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracottaDark,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  metricLabel: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  telemetryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  telemetryLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  telemetryVal: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.aiTealDark,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginVertical: SPACING.xs,
  },
  emptyCard: {
    backgroundColor: COLORS.greenSurface,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  emptyText: {
    color: COLORS.deepGreen,
    fontWeight: '700',
  },
  verCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.sm,
  },
  verHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  artisanName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  clusterText: {
    fontSize: 12,
    color: COLORS.deepGreen,
    marginTop: 2,
  },
  timeBadge: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  certBox: {
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    marginVertical: SPACING.sm,
  },
  certLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  craftLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  rejectBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: COLORS.actionRedLight,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectText: {
    color: COLORS.actionRed,
    fontWeight: '700',
    fontSize: 13,
  },
  approveBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: COLORS.actionGreenLight,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveText: {
    color: COLORS.actionGreen,
    fontWeight: '800',
    fontSize: 13,
  },
});
