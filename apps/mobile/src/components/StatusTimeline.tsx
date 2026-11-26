import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';
import { useTranslation } from 'react-i18next';

export interface TimelineStep {
  key: string;
  label: string;
  icon: string;
  date?: string;
  description?: string;
  responsibleParty?: string;
  responsibleRole?: 'artisan' | 'buyer' | 'both';
}

interface StatusTimelineProps {
  currentStatus: string;
  steps?: TimelineStep[];
  onStepPress?: (step: TimelineStep) => void;
  languageCode?: string;
}

export const buildDefaultOrderSteps = (lang = 'en', timestamps?: Record<string, string>): TimelineStep[] => [
  {
    key: 'enquiry',
    label: lang === 'ta' ? 'விசாரிப்பு' : lang === 'hi' ? 'पूछताछ' : 'Enquiry',
    icon: '💬',
    description:
      lang === 'ta'
        ? 'வாங்குபவர் கைவினை கோரிக்கை அனுப்பியுள்ளார்'
        : lang === 'hi'
          ? 'खरीदार ने शिल्प अनुरोध भेजा है'
          : 'Buyer sent inquiry request',
    responsibleParty: lang === 'ta' ? '👤 கைவினைஞர் ஏற்பு' : lang === 'hi' ? '👤 कारीगर स्वीकृति' : '👤 Artisan Confirmation',
    responsibleRole: 'artisan',
    date: timestamps?.enquiry,
  },
  {
    key: 'confirmed',
    label: lang === 'ta' ? 'உறுதி செய்யப்பட்டது' : lang === 'hi' ? 'पुष्टीकृत' : 'Confirmed',
    icon: '📝',
    description:
      lang === 'ta'
        ? 'ஆர்டர் ஏற்கப்பட்டது & இருப்பு ஒதுக்கப்பட்டது'
        : lang === 'hi'
          ? 'ऑर्डर स्वीकृत व इन्वेंट्री आरक्षित'
          : 'Order confirmed & advance secured',
    responsibleParty: lang === 'ta' ? '🔨 உற்பத்தி தொடக்கம்' : lang === 'hi' ? '🔨 निर्माण प्रारंभ' : '🔨 Artisan Production',
    responsibleRole: 'artisan',
    date: timestamps?.confirmed,
  },
  {
    key: 'in_production',
    label: lang === 'ta' ? 'உற்பத்தியில் உள்ளது' : lang === 'hi' ? 'प्रगति पर' : 'In Production',
    icon: '🔨',
    description:
      lang === 'ta'
        ? 'கைவினைஞர் உற்பத்தி செய்து வருகிறார்'
        : lang === 'hi'
          ? 'कारीगर द्वारा शिल्प निर्माण चालू'
          : 'Artisan actively crafting items',
    responsibleParty: lang === 'ta' ? '📦 பேக்கிங் தயார்' : lang === 'hi' ? '📦 पैकिंग तैयारी' : '📦 Artisan Quality Check',
    responsibleRole: 'artisan',
    date: timestamps?.in_production,
  },
  {
    key: 'ready_to_ship',
    label: lang === 'ta' ? 'அனுப்பத் தயார்' : lang === 'hi' ? 'भेजने को तैयार' : 'Ready to Ship',
    icon: '📦',
    description:
      lang === 'ta'
        ? 'தரப் பரிசோதனை முடிந்து பார்சல் தயார்'
        : lang === 'hi'
          ? 'गुणवत्ता जांच व पैकिंग पूर्ण'
          : 'Inspected, packed & dispatch ready',
    responsibleParty: lang === 'ta' ? '🚚 கூரியர் ஒப்படைப்பு' : lang === 'hi' ? '🚚 कूरियर प्रेषण' : '🚚 Artisan Dispatch',
    responsibleRole: 'artisan',
    date: timestamps?.ready_to_ship,
  },
  {
    key: 'shipped',
    label: lang === 'ta' ? 'அனுப்பப்பட்டது' : lang === 'hi' ? 'भेजा गया' : 'Shipped',
    icon: '🚚',
    description:
      lang === 'ta'
        ? 'கூரியரில் வழியில் உள்ளது'
        : lang === 'hi'
          ? 'पारगमन में (ट्रैकिंग सक्रिय)'
          : 'In transit with tracking ID',
    responsibleParty: lang === 'ta' ? '🛍️ வாங்குபவர் ஒப்புதல்' : lang === 'hi' ? '🛍️ खरीदार रसीद' : '🛍️ Buyer Delivery Confirm',
    responsibleRole: 'buyer',
    date: timestamps?.shipped,
  },
  {
    key: 'delivered',
    label: lang === 'ta' ? 'வழங்கப்பட்டது' : lang === 'hi' ? 'डिलीवर हुआ' : 'Delivered',
    icon: '✅',
    description:
      lang === 'ta'
        ? 'பொருட்கள் கிடைத்தன & தொகை வழங்கப்பட்டது'
        : lang === 'hi'
          ? 'सामग्री प्राप्त व भुगतान जारी'
          : 'Delivered & escrow payment settled',
    responsibleParty: lang === 'ta' ? '✓ முடிந்தது' : lang === 'hi' ? '✓ पूर्ण' : '✓ Completed',
    responsibleRole: 'both',
    date: timestamps?.delivered,
  },
];

export const StatusTimeline: React.FC<StatusTimelineProps> = ({
  currentStatus,
  steps,
  onStepPress,
  languageCode = 'en',
}) => {
  const { i18n } = useTranslation();
  const lang = languageCode || i18n.language || 'en';
  const effectiveSteps = steps || buildDefaultOrderSteps(lang);

  const currentIndex = effectiveSteps.findIndex((s) => s.key === currentStatus);
  const activeIdx = currentIndex >= 0 ? currentIndex : 0;

  const handleSpeakStep = (step: TimelineStep, statusState: string) => {
    speechService.triggerHaptic('light');
    const speechText = `${step.label}. ${step.description || ''}. ${step.responsibleParty ? `Responsible: ${step.responsibleParty}.` : ''} Status: ${statusState}`;
    speechService.speak(speechText, lang);
  };

  return (
    <View style={styles.container} accessibilityRole="list" accessibilityLabel="Order Status Timeline">
      {effectiveSteps.map((step, index) => {
        const isCompleted = index < activeIdx;
        const isActive = index === activeIdx;
        const isPending = index > activeIdx;

        let statusText = lang === 'ta' ? 'நிலுவையில்' : lang === 'hi' ? 'लंबित' : 'Pending';
        if (isCompleted) statusText = lang === 'ta' ? 'முடிந்தது ✓' : lang === 'hi' ? 'पूर्ण ✓' : 'Completed ✓';
        if (isActive) statusText = lang === 'ta' ? 'செயலில் உள்ளது ⏳' : lang === 'hi' ? 'वर्तमान स्थिति ⏳' : 'Current Stage ⏳';

        return (
          <View key={step.key} style={styles.stepRow}>
            {/* Left timeline indicator */}
            <View style={styles.indicatorContainer}>
              <View
                style={[
                  styles.circle,
                  isCompleted && styles.circleCompleted,
                  isActive && styles.circleActive,
                  isPending && styles.circlePending,
                ]}
              >
                <Text style={styles.stepIcon}>{step.icon}</Text>
              </View>
              {index < effectiveSteps.length - 1 && (
                <View
                  style={[
                    styles.connectorLine,
                    index < activeIdx ? styles.connectorCompleted : styles.connectorPending,
                  ]}
                />
              )}
            </View>

            {/* Content card */}
            <View
              style={[
                styles.contentCard,
                isActive && styles.contentCardActive,
                isCompleted && styles.contentCardCompleted,
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.cardPressArea}
                onPress={() => {
                  onStepPress?.(step);
                  handleSpeakStep(step, statusText);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${step.label}, ${statusText}`}
              >
                <View style={styles.headerRow}>
                  <Text style={[styles.stepLabel, isActive && styles.stepLabelActive, isCompleted && styles.stepLabelCompleted]}>
                    {step.label}
                  </Text>
                  {step.responsibleParty && (
                    <View style={[styles.roleBadge, step.responsibleRole === 'artisan' ? styles.artisanRoleBadge : step.responsibleRole === 'buyer' ? styles.buyerRoleBadge : styles.bothRoleBadge]}>
                      <Text style={styles.roleBadgeText}>{step.responsibleParty}</Text>
                    </View>
                  )}
                  <View style={styles.speakerSpacer} />
                </View>

                {step.description && (
                  <Text style={styles.stepDesc}>{step.description}</Text>
                )}

                <View style={styles.footerRow}>
                  <Text
                    style={[
                      styles.statusBadge,
                      isCompleted && styles.badgeCompleted,
                      isActive && styles.badgeActive,
                      isPending && styles.badgePending,
                    ]}
                  >
                    {statusText}
                  </Text>
                  {step.date && <Text style={styles.dateText}>🕒 {step.date}</Text>}
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                style={[styles.speakerBtn, styles.speakerFloating]}
                onPress={() => handleSpeakStep(step, statusText)}
                accessibilityLabel="Speak stage info"
              >
                <Text style={styles.speakerIcon}>🔊</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: SPACING.md,
  },
  stepRow: {
    flexDirection: 'row',
    marginBottom: SPACING.sm,
  },
  indicatorContainer: {
    alignItems: 'center',
    width: 52,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.creamMuted,
    borderWidth: 2,
    borderColor: COLORS.borderDark,
    zIndex: 2,
  },
  circleCompleted: {
    backgroundColor: COLORS.actionGreenLight,
    borderColor: COLORS.actionGreen,
  },
  circleActive: {
    backgroundColor: COLORS.terracottaLight,
    borderColor: COLORS.terracotta,
    borderWidth: 3,
  },
  circlePending: {
    backgroundColor: COLORS.surfaceRaised,
    borderColor: COLORS.border,
    opacity: 0.7,
  },
  stepIcon: {
    fontSize: 20,
  },
  connectorLine: {
    width: 3,
    flex: 1,
    minHeight: 28,
  },
  connectorCompleted: {
    backgroundColor: COLORS.actionGreen,
  },
  connectorPending: {
    backgroundColor: COLORS.border,
  },
  contentCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginLeft: SPACING.sm,
    marginBottom: SPACING.sm,
    position: 'relative',
  },
  cardPressArea: {
    padding: SPACING.md,
  },
  speakerFloating: {
    position: 'absolute',
    top: SPACING.sm,
    right: SPACING.sm,
    zIndex: 2,
  },
  speakerSpacer: {
    width: 32,
    height: 24,
  },
  contentCardActive: {
    borderColor: COLORS.terracotta,
    backgroundColor: COLORS.cream,
    borderWidth: 2,
  },
  contentCardCompleted: {
    borderColor: COLORS.actionGreen,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
  },
  stepLabelActive: {
    color: COLORS.terracottaDark,
  },
  stepLabelCompleted: {
    color: COLORS.actionGreen,
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    marginRight: 6,
  },
  artisanRoleBadge: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  buyerRoleBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  bothRoleBadge: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#22C55E',
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  speakerBtn: {
    padding: SPACING.xs,
    marginLeft: SPACING.xs,
  },
  speakerIcon: {
    fontSize: 18,
  },
  stepDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
  },
  badgeCompleted: {
    backgroundColor: COLORS.actionGreenLight,
    color: COLORS.actionGreen,
  },
  badgeActive: {
    backgroundColor: COLORS.terracottaLight,
    color: COLORS.terracottaDark,
  },
  badgePending: {
    backgroundColor: COLORS.creamMuted,
    color: COLORS.textMuted,
  },
  dateText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
});
