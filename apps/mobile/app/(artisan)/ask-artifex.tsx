import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Animated,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { liveSpeechService, SpeechState } from '@/services/liveSpeech';
import { apiClient } from '@/services/api';
import { formatCurrency } from '@/i18n/formatters';
import { ArtifexLogo } from '@/components/ArtifexLogo';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';

interface QAMessage {
  id: string;
  question: string;
  answer: string;
  timestamp: string;
  language: string;
  metrics?: {
    products_count: number;
    low_stock_count: number;
    pending_orders_count: number;
    total_revenue: number;
  };
}

export default function AskArtifexScreen() {
  const { t } = useTranslation(['artisan', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const profile = useAuthStore((state) => state.profile);

  const [questionText, setQuestionText] = useState('');
  const [speechState, setSpeechState] = useState<SpeechState>('idle');
  const [isAsking, setIsAsking] = useState(false);
  const [currentAnswer, setCurrentAnswer] = useState<string | null>(null);
  const [currentMetrics, setCurrentMetrics] = useState<any>(null);
  const [history, setHistory] = useState<QAMessage[]>([]);
  const [isPlayingTts, setIsPlayingTts] = useState(false);

  // Pulse animation for mic button
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (speechState === 'listening') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.25,
            duration: 700,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 700,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(1);
    }
  }, [speechState, pulseAnim]);

  useEffect(() => {
    liveSpeechService.setLanguage(selectedLanguage);
    liveSpeechService.setListener({
      onPartialTranscript: (partial) => {
        setQuestionText(partial);
      },
      onFinalTranscript: (final) => {
        setQuestionText(final);
      },
      onStateChange: (state) => {
        setSpeechState(state);
      },
      onError: (err) => {
        Alert.alert('Microphone Error', err);
        setSpeechState('idle');
      },
    });

    return () => {
      liveSpeechService.setListener(null);
      liveSpeechService.stop();
    };
  }, [selectedLanguage]);

  const handleToggleRecord = async () => {
    speechService.triggerHaptic('medium');
    if (speechState === 'listening') {
      await liveSpeechService.stop();
    } else {
      setQuestionText('');
      await liveSpeechService.start(selectedLanguage);
    }
  };

  const handleAsk = async (textToSubmit?: string) => {
    const q = (textToSubmit || questionText).trim();
    if (!q) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'கேள்வி தேவை' : selectedLanguage === 'hi' ? 'प्रश्न दर्ज करें' : 'Question Required',
        selectedLanguage === 'ta'
          ? 'தயவுசெய்து உங்கள் கேள்வியைப் பேசவும் அல்லது எழுதவும்.'
          : selectedLanguage === 'hi'
            ? 'कृपया अपना प्रश्न बोलें या लिखें।'
            : 'Please speak or enter your question.'
      );
      return;
    }

    if (speechState === 'listening') {
      await liveSpeechService.stop();
    }

    speechService.triggerHaptic('success');
    setIsAsking(true);
    setCurrentAnswer(null);

    try {
      const res = await apiClient.askArtifex(q, selectedLanguage);
      if (res && res.data) {
        const ans = res.data.answer;
        const metrics = res.data.metrics;
        setCurrentAnswer(ans);
        setCurrentMetrics(metrics);

        const newMsg: QAMessage = {
          id: 'qa_' + Date.now(),
          question: q,
          answer: ans,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          language: selectedLanguage,
          metrics,
        };
        setHistory((prev) => [newMsg, ...prev]);

        // Auto speak answer
        speechService.speak(ans, selectedLanguage);
      }
    } catch (err: any) {
      console.error('Ask Artifex error:', err);
      Alert.alert(
        'Assistant Notice',
        err?.message || 'Could not reach Ask Artifex. Please try again.'
      );
    } finally {
      setIsAsking(false);
    }
  };

  const handleSpeakAnswer = (text: string) => {
    speechService.triggerHaptic('light');
    setIsPlayingTts(true);
    speechService.speak(text, selectedLanguage);
    setTimeout(() => setIsPlayingTts(false), 2000);
  };

  const QUICK_QUESTIONS = [
    {
      label: selectedLanguage === 'ta' ? '📊 என் விற்பனை மற்றும் வருமானம் எவ்வளவு?' : selectedLanguage === 'hi' ? '📊 मेरी कुल कमाई और बिक्री क्या है?' : '📊 What is my total sales and revenue?',
      text: selectedLanguage === 'ta' ? 'என் மொத்த விற்பனை மற்றும் வருமானம் எவ்வளவு?' : selectedLanguage === 'hi' ? 'मेरी कुल बिक्री और आय कितनी है?' : 'What is my total sales and revenue?',
    },
    {
      label: selectedLanguage === 'ta' ? '📦 எத்தனை ஆர்டர்கள் நிலுவையில் உள்ளன?' : selectedLanguage === 'hi' ? '📦 कितने ऑर्डर पूरे करने बाकी हैं?' : '📦 How many pending orders do I have?',
      text: selectedLanguage === 'ta' ? 'எனக்கு எத்தனை ஆர்டர்கள் நிலுவையில் உள்ளன?' : selectedLanguage === 'hi' ? 'मेरे पास कितने लंबित ऑर्डर हैं?' : 'How many pending orders do I have to fulfill?',
    },
    {
      label: selectedLanguage === 'ta' ? '⚠️ எந்த தயாரிப்புகளில் இருப்பு குறைவாக உள்ளது?' : selectedLanguage === 'hi' ? '⚠️ किन उत्पादों का स्टॉक कम है?' : '⚠️ Which products are low on stock?',
      text: selectedLanguage === 'ta' ? 'எந்த தயாரிப்புகளுக்கு இருப்பு குறைவாக உள்ளது?' : selectedLanguage === 'hi' ? 'किन शिल्पों का स्टॉक कम है?' : 'Which of my products have low stock?',
    },
    {
      label: selectedLanguage === 'ta' ? '💡 விற்பனையை அதிகரிக்க நான் என்ன செய்ய வேண்டும்?' : selectedLanguage === 'hi' ? '💡 बिक्री बढ़ाने के लिए क्या करें?' : '💡 How can I improve my craft sales?',
      text: selectedLanguage === 'ta' ? 'விற்பனையை அதிகரிக்க சிறந்த ஆலோசனைகளை கூறுங்கள்.' : selectedLanguage === 'hi' ? 'कारीगरी बिक्री बढ़ाने के लिए सुझाव दें।' : 'What advice do you have to increase my craft sales?',
    },
  ];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.content}>
        {/* Top Header Card */}
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            <ArtifexLogo size="sm" variant="compact" />
            <View style={styles.langPill}>
              <Text style={styles.langPillText}>
                🌐 {selectedLanguage.toUpperCase()}
              </Text>
            </View>
          </View>
          <Text style={styles.headerTitle}>
            {selectedLanguage === 'ta'
              ? 'ஆர்ட்டிஃபெக்ஸ் AI உதவியாளர்'
              : selectedLanguage === 'hi'
                ? 'आर्टिफ़ेक्स ध्वनि सहायक'
                : 'Ask Artifex Voice Assistant'}
          </Text>
          <Text style={styles.headerSub}>
            {selectedLanguage === 'ta'
              ? 'உங்கள் தயாரிப்புகள், ஆர்டர்கள் மற்றும் வணிகம் குறித்து உங்கள் சொந்த மொழியில் கேளுங்கள்.'
              : selectedLanguage === 'hi'
                ? 'अपने उत्पादों, ऑर्डर और कमाई के बारे में अपनी भाषा में पूछें।'
                : 'Ask about your store inventory, orders, revenue, and craft business in your language.'}
          </Text>
        </View>

        {/* Quick Metrics Bar if available */}
        {currentMetrics && (
          <View style={styles.metricsBar}>
            <View style={styles.metricItem}>
              <Text style={styles.metricVal}>{currentMetrics.products_count}</Text>
              <Text style={styles.metricLbl}>Products</Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={[styles.metricVal, { color: COLORS.terracotta }]}>
                {currentMetrics.low_stock_count}
              </Text>
              <Text style={styles.metricLbl}>Low Stock</Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={styles.metricVal}>{currentMetrics.pending_orders_count}</Text>
              <Text style={styles.metricLbl}>Pending</Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={[styles.metricVal, { color: COLORS.deepGreen }]}>
                {formatCurrency(currentMetrics.total_revenue, selectedLanguage)}
              </Text>
              <Text style={styles.metricLbl}>Revenue</Text>
            </View>
          </View>
        )}

        {/* Mic Interaction Centerpiece */}
        <View style={styles.micSection}>
          <Animated.View style={[styles.micPulseRing, { transform: [{ scale: pulseAnim }] }]}>
            <TouchableOpacity
              style={[
                styles.micButton,
                speechState === 'listening' && styles.micButtonActive,
              ]}
              onPress={handleToggleRecord}
              accessibilityLabel={speechState === 'listening' ? 'Stop recording' : 'Start speaking'}
            >
              <Text style={styles.micIcon}>
                {speechState === 'listening' ? '⏹️' : '🎙️'}
              </Text>
            </TouchableOpacity>
          </Animated.View>

          <Text style={styles.micStatusText}>
            {speechState === 'listening'
              ? selectedLanguage === 'ta'
                ? 'கேட்கிறது... பேசுங்கள்'
                : selectedLanguage === 'hi'
                  ? 'सुन रहा हूँ... बोलिए'
                  : 'Listening... Speak your question'
              : selectedLanguage === 'ta'
                ? 'பேச மைக்கை அழுத்தவும்'
                : selectedLanguage === 'hi'
                  ? 'बोलने के लिए माइक दबाएं'
                  : 'Tap microphone to speak'}
          </Text>
        </View>

        {/* Question Input & Submit Row */}
        <View style={styles.inputCard}>
          <Text style={styles.inputLabel}>
            {selectedLanguage === 'ta' ? 'உங்கள் கேள்வி:' : selectedLanguage === 'hi' ? 'आपका प्रश्न:' : 'Your Question:'}
          </Text>
          <TextInput
            style={styles.textInput}
            multiline
            placeholder={
              selectedLanguage === 'ta'
                ? 'கேள்வியை இங்கு தட்டச்சு செய்யவும் அல்லது பேசவும்...'
                : selectedLanguage === 'hi'
                  ? 'प्रश्न यहाँ लिखें या ऊपर माइक से बोलें...'
                  : 'Type your question or speak via mic...'
            }
            placeholderTextColor={COLORS.textMuted}
            value={questionText}
            onChangeText={setQuestionText}
            accessibilityLabel="Question input box"
          />

          <TouchableOpacity
            style={[styles.askButton, isAsking && styles.askButtonDisabled]}
            onPress={() => handleAsk()}
            disabled={isAsking}
            accessibilityLabel="Submit question to assistant"
          >
            {isAsking ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text style={styles.askButtonText}>
                {selectedLanguage === 'ta'
                  ? '✨ உதவியாளரிடம் கேள்'
                  : selectedLanguage === 'hi'
                    ? '✨ आर्टिफ़ेक्स से पूछें'
                    : '✨ Ask Artifex'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Suggested Quick Question Pills */}
        <View style={styles.quickQuestionsRow}>
          <Text style={styles.quickTitle}>
            {selectedLanguage === 'ta' ? 'விரைவு கேள்விகள்:' : selectedLanguage === 'hi' ? 'त्वरित प्रश्न:' : 'Quick Inquiries:'}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsScroll}>
            {QUICK_QUESTIONS.map((item, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.quickPill}
                onPress={() => {
                  setQuestionText(item.text);
                  handleAsk(item.text);
                }}
              >
                <Text style={styles.quickPillText}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Active AI Answer Card */}
        {currentAnswer && (
          <View style={styles.answerCard}>
            <View style={styles.answerHeader}>
              <View style={styles.verifiedBadge}>
                <Text style={styles.verifiedBadgeText}>✓ Grounded on Your Real Store Data</Text>
              </View>
              <TouchableOpacity
                style={styles.speakAnswerBtn}
                onPress={() => handleSpeakAnswer(currentAnswer)}
                accessibilityLabel="Listen to answer"
              >
                <Text style={styles.speakerIcon}>{isPlayingTts ? '🔊...' : '🔊 Read Out'}</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.answerBody}>{currentAnswer}</Text>
          </View>
        )}

        {/* Conversation History */}
        {history.length > 1 && (
          <View style={styles.historySection}>
            <Text style={styles.historyTitle}>
              🕒 {selectedLanguage === 'ta' ? 'முந்தைய கேள்விகள்' : selectedLanguage === 'hi' ? 'पिछली बातचीत' : 'Recent Inquiries'}
            </Text>
            {history.slice(1).map((msg) => (
              <View key={msg.id} style={styles.historyItem}>
                <Text style={styles.historyQuestion}>Q: {msg.question}</Text>
                <Text style={styles.historyAnswer}>A: {msg.answer}</Text>
                <View style={styles.historyFooter}>
                  <Text style={styles.historyTime}>{msg.timestamp}</Text>
                  <TouchableOpacity onPress={() => handleSpeakAnswer(msg.answer)}>
                    <Text style={styles.historySpeakIcon}>🔊 Play</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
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
  headerCard: {
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  langPill: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  langPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  headerSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 18,
    marginTop: 4,
  },
  metricsBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFDF9',
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
    justifyContent: 'space-around',
  },
  metricItem: {
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  metricLbl: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 2,
  },
  micSection: {
    alignItems: 'center',
    marginVertical: SPACING.lg,
  },
  micPulseRing: {
    padding: 6,
    borderRadius: 60,
    backgroundColor: 'rgba(224, 87, 43, 0.15)',
  },
  micButton: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  micButtonActive: {
    backgroundColor: '#DC2626',
  },
  micIcon: {
    fontSize: 36,
  },
  micStatusText: {
    marginTop: SPACING.sm,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  inputCard: {
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  textInput: {
    minHeight: 64,
    backgroundColor: '#FAF7F2',
    borderRadius: RADIUS.sm,
    padding: SPACING.sm,
    fontSize: 14,
    color: COLORS.textPrimary,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.sm,
  },
  askButton: {
    backgroundColor: COLORS.deepGreen,
    paddingVertical: 12,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askButtonDisabled: {
    opacity: 0.6,
  },
  askButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  quickQuestionsRow: {
    marginBottom: SPACING.md,
  },
  quickTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  pillsScroll: {
    gap: 8,
  },
  quickPill: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  quickPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  answerCard: {
    backgroundColor: '#F3F9F5',
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: '#34A853',
    marginBottom: SPACING.md,
  },
  answerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 6,
  },
  verifiedBadge: {
    backgroundColor: '#E6F4EA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
  },
  verifiedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#137333',
  },
  speakAnswerBtn: {
    backgroundColor: '#FFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#34A853',
  },
  speakerIcon: {
    fontSize: 12,
    fontWeight: '700',
    color: '#137333',
  },
  answerBody: {
    fontSize: 14,
    lineHeight: 22,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  historySection: {
    marginTop: SPACING.md,
  },
  historyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 8,
  },
  historyItem: {
    backgroundColor: COLORS.surface,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  historyQuestion: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  historyAnswer: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
    lineHeight: 16,
  },
  historyFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  historyTime: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  historySpeakIcon: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
});
