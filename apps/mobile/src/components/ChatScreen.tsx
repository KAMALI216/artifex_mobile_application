import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface ChatMessageItem {
  id: string;
  senderId: string;
  isMe: boolean;
  text: string;
  originalText?: string;
  translatedText?: string;
  sourceLang?: string;
  targetLang?: string;
  audioUrl?: string;
  transcript?: string;
  attachments?: string[];
  isRead: boolean;
  createdAt: string;
}

interface ChatScreenProps {
  conversationId: string;
  recipientName: string;
  messages: ChatMessageItem[];
  onSendMessage: (text: string) => void;
  onSendVoice?: (audioUri: string, transcript: string) => void;
  onSendAttachment?: (imageUri: string) => void;
  onReportUser?: (reason: string) => void;
  onBlockUser?: () => void;
}

export const ChatScreen: React.FC<ChatScreenProps> = ({
  conversationId: _conversationId,
  recipientName,
  messages,
  onSendMessage,
  onSendVoice,
  onSendAttachment: _onSendAttachment,
  onReportUser,
  onBlockUser,
}) => {
  const [inputText, setInputText] = useState('');
  const [showOriginalMap, setShowOriginalMap] = useState<Record<string, boolean>>({});
  const [showOptionsModal, setShowOptionsModal] = useState(false);

  const toggleTranslation = (messageId: string) => {
    speechService.triggerHaptic('light');
    setShowOriginalMap((prev) => ({
      ...prev,
      [messageId]: !prev[messageId],
    }));
  };

  const handleSend = () => {
    if (!inputText.trim()) return;
    speechService.triggerHaptic('light');
    onSendMessage(inputText.trim());
    setInputText('');
  };

  const handleSpeakMessage = (text: string, lang?: string) => {
    speechService.triggerHaptic('light');
    speechService.speak(text, lang || 'hi');
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>{recipientName}</Text>
          <View style={styles.translationPill}>
            <Text style={styles.translationPillText}>🌐 Auto-Translating (IndicTrans2)</Text>
          </View>
        </View>

        <TouchableOpacity
          testID="chat-options-btn"
          style={styles.moreBtn}
          onPress={() => setShowOptionsModal((prev) => !prev)}
        >
          <Text style={styles.moreBtnText}>⋮</Text>
        </TouchableOpacity>
      </View>

      {/* Safety Options Sheet (Report / Block) */}
      {showOptionsModal && (
        <View testID="chat-options-sheet" style={styles.optionsSheet}>
          <TouchableOpacity
            testID="chat-report-user-btn"
            style={styles.optionItem}
            onPress={() => {
              setShowOptionsModal(false);
              onReportUser?.('inappropriate_content');
            }}
          >
            <Text style={styles.optionItemText}>🚩 Report User</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="chat-block-user-btn"
            style={[styles.optionItem, styles.blockItem]}
            onPress={() => {
              setShowOptionsModal(false);
              onBlockUser?.();
            }}
          >
            <Text style={[styles.optionItemText, styles.blockText]}>🚫 Block User</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Message List */}
      <ScrollView
        style={styles.messagesList}
        contentContainerStyle={styles.messagesContent}
        testID="chat-messages-scroll"
      >
        {messages.map((msg) => {
          const isShowingOriginal = showOriginalMap[msg.id] || false;
          const hasTranslation = Boolean(msg.translatedText && msg.translatedText !== msg.text);
          const displayText = hasTranslation
            ? isShowingOriginal
              ? msg.originalText || msg.text
              : msg.translatedText || msg.text
            : msg.text;

          return (
            <View
              key={msg.id}
              testID={`chat-message-${msg.id}`}
              style={[
                styles.messageBubbleContainer,
                msg.isMe ? styles.myMessageContainer : styles.otherMessageContainer,
              ]}
            >
              <View
                style={[
                  styles.messageBubble,
                  msg.isMe ? styles.myMessageBubble : styles.otherMessageBubble,
                ]}
              >
                {/* Voice Note Player if audio message */}
                {msg.audioUrl && (
                  <View style={styles.audioContainer}>
                    <TouchableOpacity
                      testID={`play-voice-${msg.id}`}
                      style={styles.playBtn}
                      onPress={() => handleSpeakMessage(msg.transcript || 'Voice Message', msg.sourceLang)}
                    >
                      <Text style={styles.playIcon}>▶️</Text>
                    </TouchableOpacity>
                    <View style={styles.audioWaveform}>
                      <Text style={styles.voiceDuration}>Voice Message (ASR)</Text>
                      {msg.transcript && (
                        <Text style={styles.audioTranscript}>"{msg.transcript}"</Text>
                      )}
                    </View>
                  </View>
                )}

                {/* Attachments if any */}
                {msg.attachments && msg.attachments.length > 0 && (
                  <View style={styles.attachmentsRow}>
                    {msg.attachments.map((attUri, idx) => (
                      <Image
                        key={idx}
                        source={{ uri: attUri }}
                        style={styles.attachmentThumb}
                        resizeMode="cover"
                      />
                    ))}
                  </View>
                )}

                {/* Text Body */}
                {displayText ? (
                  <Text style={[styles.messageText, msg.isMe && styles.myMessageText]}>
                    {displayText}
                  </Text>
                ) : null}

                {/* Translation Toggle & Speaker Button */}
                <View style={styles.footerRow}>
                  {hasTranslation && (
                    <TouchableOpacity
                      testID={`toggle-translation-${msg.id}`}
                      style={styles.translationToggle}
                      onPress={() => toggleTranslation(msg.id)}
                    >
                      <Text style={styles.translationToggleText}>
                        {isShowingOriginal ? 'Show Translated' : 'Show Original'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <View style={styles.receiptContainer}>
                    <Text style={styles.timestamp}>
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                    {msg.isMe && (
                      <Text
                        testID={`receipt-status-${msg.id}`}
                        style={styles.receiptTick}
                      >
                        {msg.isRead ? '✓✓' : '✓'}
                      </Text>
                    )}
                  </View>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {/* Input Bar */}
      <View style={styles.inputBar}>
        <TextInput
          testID="chat-input-field"
          style={styles.textInput}
          value={inputText}
          onChangeText={setInputText}
          placeholder="Type message in your language..."
          placeholderTextColor={COLORS.textMuted}
        />

        {onSendVoice && (
          <TouchableOpacity
            testID="chat-voice-record-btn"
            style={styles.voiceRecordBtn}
            onPress={() => onSendVoice('voice_note_123.wav', 'Mock transcribed speech in Hindi')}
          >
            <Text style={styles.inputActionIcon}>🎙️</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          testID="chat-send-btn"
          style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
          onPress={handleSend}
          disabled={!inputText.trim()}
        >
          <Text style={styles.sendIcon}>➤</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamBorder,
  },
  headerInfo: {
    flex: 1,
  },
  headerTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  translationPill: {
    marginTop: 2,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.aiTealSurface,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  translationPillText: {
    fontSize: 10,
    color: COLORS.aiTealDark,
    fontWeight: '600',
  },
  moreBtn: {
    padding: SPACING.xs,
  },
  moreBtnText: {
    fontSize: 20,
    color: COLORS.textSecondary,
  },
  optionsSheet: {
    position: 'absolute',
    top: 55,
    right: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 10,
    width: 160,
  },
  optionItem: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamBorder,
  },
  optionItemText: {
    fontSize: 13,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  blockItem: {
    borderBottomWidth: 0,
  },
  blockText: {
    color: COLORS.actionRed,
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  messageBubbleContainer: {
    flexDirection: 'row',
    marginBottom: SPACING.xs,
  },
  myMessageContainer: {
    justifyContent: 'flex-end',
  },
  otherMessageContainer: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '82%',
    padding: SPACING.sm,
    borderRadius: RADIUS.lg,
  },
  myMessageBubble: {
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 2,
  },
  otherMessageBubble: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderBottomLeftRadius: 2,
  },
  messageText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
  },
  myMessageText: {
    color: COLORS.textInverse,
  },
  audioContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  playBtn: {
    backgroundColor: COLORS.surfaceRaised,
    borderRadius: RADIUS.full,
    padding: SPACING.xs,
  },
  playIcon: {
    fontSize: 16,
  },
  audioWaveform: {
    flex: 1,
  },
  voiceDuration: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  audioTranscript: {
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.textPrimary,
  },
  attachmentsRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  attachmentThumb: {
    width: 120,
    height: 90,
    borderRadius: RADIUS.sm,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    gap: SPACING.xs,
  },
  translationToggle: {
    backgroundColor: 'rgba(0,0,0,0.06)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  translationToggleText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  receiptContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 'auto',
  },
  timestamp: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  receiptTick: {
    fontSize: 11,
    color: COLORS.aiTealLight,
    fontWeight: '700',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.creamBorder,
    gap: SPACING.xs,
  },
  textInput: {
    flex: 1,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  voiceRecordBtn: {
    padding: SPACING.xs,
  },
  inputActionIcon: {
    fontSize: 22,
  },
  sendBtn: {
    backgroundColor: COLORS.primary,
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: COLORS.creamBorder,
  },
  sendIcon: {
    color: COLORS.textInverse,
    fontSize: 16,
    marginLeft: 2,
  },
});
