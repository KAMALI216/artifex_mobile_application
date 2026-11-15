import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity } from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';

interface ChatMessage {
  id: string;
  sender: 'artisan' | 'buyer';
  text: string;
  translatedText?: string;
  isAudio?: boolean;
  time: string;
}

export default function BuyerMessagesScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';

  const initialMessages: ChatMessage[] = [
    {
      id: 'msg-1',
      sender: 'buyer',
      text:
        selectedLanguage === 'ta'
          ? 'வணக்கம் ராமேஸ்வர், 25-ஆம் தேதிக்குள் 50 டெரகோட்டா கலசங்களை நீங்கள் தயார் செய்ய முடியுமா?'
          : selectedLanguage === 'hi'
          ? 'नमस्ते रामेश्वर जी, क्या आप 50 टेराकोटा कलश 25 तारीख तक तैयार कर सकते हैं?'
          : 'Hello Rameshwar, can you prepare 50 terracotta kalash pieces by the 25th?',
      time: '10:30 AM',
    },
    {
      id: 'msg-2',
      sender: 'artisan',
      text:
        selectedLanguage === 'ta'
          ? 'ஆம் ஐயா, சக்கரத்தில் வேலை தொடங்கிவிட்டது. களிமண்ணின் தரம் மிகவும் சிறப்பாக உள்ளது.'
          : selectedLanguage === 'hi'
          ? 'हाँ बाबूजी, चाक पर काम शुरू हो गया है। मिट्टी की गुणवत्ता बहुत उत्तम है।'
          : 'Yes sir, work has begun on the potters wheel. The clay quality is exceptional.',
      translatedText:
        selectedLanguage === 'ta'
          ? 'வேலை ஆரம்பமாகிவிட்டது. சிறந்த தரம்.'
          : selectedLanguage === 'hi'
          ? 'काम शुरू हो चुका है। मिट्टी उत्तम है।'
          : 'Yes sir, work has started on the wheel. Clay quality is excellent.',
      isAudio: true,
      time: '10:35 AM',
    },
    {
      id: 'msg-3',
      sender: 'buyer',
      text:
        selectedLanguage === 'ta'
          ? 'மிக நன்று! நாங்கள் எஸ்க்ரோவில் முன்பணத்தை செலுத்திவிட்டோம்.'
          : selectedLanguage === 'hi'
          ? 'बहुत बढ़िया! हमने एस्क्रो में एडवांस भुगतान जमा कर दिया है।'
          : 'Great! We have deposited the advance escrow milestone.',
      time: '10:40 AM',
    },
  ];

  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [inputText, setInputText] = useState('');

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'செய்திகள் மற்றும் தானியங்கி மொழிபெயர்ப்பு. கைவினைஞர்களுடன் நேரடியாக உங்கள் தாய்மொழியில் பேசலாம்.'
      : selectedLanguage === 'hi'
      ? 'शिल्पकार संवाद एवं स्वचालित अनुवाद। कारीगर अपनी बोली में बोलते हैं और आप अपनी भाषा में पढ़ते व सुनते हैं।'
      : 'Artisan communication and automated translation. Chat directly with GI cluster makers with real-time translation.';

  const handleSendMessage = () => {
    if (!inputText.trim()) return;
    speechService.triggerHaptic('light');

    const newMsg: ChatMessage = {
      id: 'msg-' + Date.now(),
      sender: 'buyer',
      text: inputText,
      time: 'Just now',
    };

    setMessages((prev) => [...prev, newMsg]);
    setInputText('');
  };

  const handlePlayVoiceNote = (msg: ChatMessage) => {
    speechService.triggerHaptic('medium');
    speechService.speak(msg.text, selectedLanguage);
  };

  return (
    <View style={styles.container}>
      {/* Thread Header */}
      <View style={styles.topBar}>
        <View style={styles.artisanHeader}>
          <Text style={styles.artisanAvatar}>🏺</Text>
          <View>
            <Text style={styles.artisanName}>
              {selectedLanguage === 'ta'
                ? 'ராமேஸ்வர் குமார் • கைவினைஞர்'
                : selectedLanguage === 'hi'
                ? 'रामेश्वर कुमार • कारीगर'
                : 'Rameshwar Kumar • Artisan'}
            </Text>
            <Text style={styles.clusterSub}>
              {selectedLanguage === 'ta'
                ? 'கோரக்பூர் டெரகோட்டா • ஆன்லைன் 🟢'
                : selectedLanguage === 'hi'
                ? 'गोरखपुर टेराकोटा • ऑनलाइन 🟢'
                : 'Gorakhpur Terracotta • Online 🟢'}
            </Text>
          </View>
        </View>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Messages Stream */}
      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const isBuyer = item.sender === 'buyer';
          return (
            <View
              style={[
                styles.messageBubble,
                isBuyer ? styles.buyerBubble : styles.artisanBubble,
              ]}
            >
              {item.isAudio && (
                <TouchableOpacity
                  style={styles.voiceNoteRow}
                  onPress={() => handlePlayVoiceNote(item)}
                  accessibilityLabel="Play artisan voice note"
                >
                  <Text style={styles.playIcon}>▶️</Text>
                  <Text style={styles.voiceNoteLabel}>
                    {selectedLanguage === 'ta'
                      ? 'குரல் பதிவு'
                      : selectedLanguage === 'hi'
                      ? 'आवाज सुनें'
                      : 'Voice Note'}
                  </Text>
                </TouchableOpacity>
              )}

              <Text
                style={[
                  styles.messageText,
                  isBuyer ? styles.buyerText : styles.artisanText,
                ]}
              >
                {item.text}
              </Text>

              {item.translatedText && (
                <View style={styles.translationBox}>
                  <Text style={styles.translationLabel}>✨ AI Translation:</Text>
                  <Text style={styles.translationText}>{item.translatedText}</Text>
                </View>
              )}

              <Text
                style={[
                  styles.timeText,
                  isBuyer ? styles.buyerTime : styles.artisanTime,
                ]}
              >
                {item.time}
              </Text>
            </View>
          );
        }}
      />

      {/* Bottom Input Row */}
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder={
            selectedLanguage === 'ta'
              ? 'செய்தியை உள்ளிடவும்...'
              : selectedLanguage === 'hi'
              ? 'संदेश लिखें...'
              : 'Type a message...'
          }
          placeholderTextColor={COLORS.textMuted}
          value={inputText}
          onChangeText={setInputText}
        />
        <TouchableOpacity
          style={styles.sendBtn}
          onPress={handleSendMessage}
          accessibilityLabel="Send message"
        >
          <Text style={styles.sendIcon}>→</Text>
        </TouchableOpacity>
      </View>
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
  artisanHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  artisanAvatar: {
    fontSize: 26,
    marginRight: SPACING.sm,
  },
  artisanName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  clusterSub: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '600',
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  messageBubble: {
    maxWidth: '82%',
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.xs,
  },
  buyerBubble: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.deepGreen,
    borderBottomRightRadius: 4,
  },
  artisanBubble: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  buyerText: {
    color: COLORS.textInverse,
  },
  artisanText: {
    color: COLORS.textPrimary,
  },
  voiceNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamMuted,
    padding: 6,
    borderRadius: RADIUS.md,
    marginBottom: 6,
    gap: 6,
  },
  playIcon: {
    fontSize: 16,
  },
  voiceNoteLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  translationBox: {
    backgroundColor: COLORS.creamSurface,
    padding: 6,
    borderRadius: RADIUS.sm,
    marginTop: 6,
  },
  translationLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.aiTealDark,
  },
  translationText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  timeText: {
    fontSize: 10,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  buyerTime: {
    color: COLORS.creamMuted,
  },
  artisanTime: {
    color: COLORS.textMuted,
  },
  inputContainer: {
    flexDirection: 'row',
    padding: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    minHeight: 48,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.deepGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendIcon: {
    color: COLORS.textInverse,
    fontSize: 20,
    fontWeight: '800',
  },
});
