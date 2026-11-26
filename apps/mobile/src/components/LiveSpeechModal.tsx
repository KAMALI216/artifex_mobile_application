import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  Animated,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { liveSpeechService, SpeechState } from '@/services/liveSpeech';
import { speechService } from '@/services/speech';
import { showUserFriendlyAlert, logDevError } from '@/services/userFriendlyErrors';
import { apiClient } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { formatIntelligentTranscript } from '@/services/voiceTextFormatter';

export interface LiveSpeechModalProps {
  visible: boolean;
  initialText?: string;
  fieldLabel: string;
  fieldPrompt?: string;
  fieldName?: string;
  categoryHint?: string;
  language?: string;
  onSave: (finalText: string) => void;
  onClose: () => void;
}

export const LiveSpeechModal: React.FC<LiveSpeechModalProps> = ({
  visible,
  initialText = '',
  fieldLabel,
  fieldPrompt,
  fieldName = 'product_name',
  categoryHint,
  language,
  onSave,
  onClose,
}) => {
  const authSelectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const setAuthLanguage = useAuthStore((state) => state.setLanguage);

  const normalizeLanguage = (code?: string): string => {
    if (!code) return 'en';
    const clean = code.trim().toLowerCase();
    if (clean.startsWith('ta')) return 'ta';
    if (clean.startsWith('hi')) return 'hi';
    if (clean.startsWith('en')) return 'en';
    return clean;
  };

  // Ensure default English is applied only when the user has not selected another language
  const [activeLanguage, setActiveLanguage] = useState<string>(() => {
    if (language?.startsWith('ta') || language?.startsWith('hi')) return language.startsWith('ta') ? 'ta' : 'hi';
    if (authSelectedLanguage?.startsWith('ta') || authSelectedLanguage?.startsWith('hi')) return authSelectedLanguage.startsWith('ta') ? 'ta' : 'hi';
    return normalizeLanguage(language || authSelectedLanguage || 'en');
  });

  const [transcript, setTranscript] = useState<string>(initialText);
  const [spokenWords, setSpokenWords] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [speechState, setSpeechState] = useState<SpeechState>('idle');
  const [seconds, setSeconds] = useState<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasUserManuallyEdited = useRef<boolean>(false);

  // Pulsing animation for microphone ring
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // STRICT REQUIREMENT: Do NOT automatically start recording on mount or reopen
  useEffect(() => {
    if (visible) {
      setTranscript(initialText || '');
      setSeconds(0);
      setSpeechState('idle');
      hasUserManuallyEdited.current = false;

      // Preserve active choice if already set to ta/hi; otherwise take non-English preference
      let resolved = activeLanguage;
      if (!resolved || resolved === 'en') {
        if (language?.startsWith('ta') || language?.startsWith('hi')) {
          resolved = language.startsWith('ta') ? 'ta' : 'hi';
        } else if (authSelectedLanguage?.startsWith('ta') || authSelectedLanguage?.startsWith('hi')) {
          resolved = authSelectedLanguage.startsWith('ta') ? 'ta' : 'hi';
        } else {
          resolved = normalizeLanguage(language || authSelectedLanguage || 'en');
        }
      }

      setActiveLanguage(resolved);
      liveSpeechService.setLanguage(resolved);
      liveSpeechService.reset();
      console.log(`[Voice Pipeline] Selected language in mobile: "${resolved}" (prop="${language}", auth="${authSelectedLanguage}")`);
    } else {
      stopListeningCleanup();
    }

    return () => {
      stopListeningCleanup();
    };
  }, [visible]);

  // Pulse animation loop while listening
  useEffect(() => {
    let animation: Animated.CompositeAnimation | null = null;
    if (speechState === 'listening') {
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.25,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
    } else {
      pulseAnim.setValue(1);
    }

    return () => {
      if (animation) animation.stop();
    };
  }, [speechState]);

  const handleLanguageChange = (langCode: string) => {
    speechService.triggerHaptic('light');
    const clean = normalizeLanguage(langCode);
    setActiveLanguage(clean);
    liveSpeechService.setLanguage(clean);
    setAuthLanguage(clean).catch(() => {});
    console.log(`[Voice Pipeline] User switched language to: "${clean}"`);
  };

  // Explicitly triggered by user pressing "Start Recording" or "Re-record"
  const handleStartRecording = async (isRetry = false) => {
    speechService.triggerHaptic('medium');
    hasUserManuallyEdited.current = false;

    if (isRetry) {
      setTranscript('');
      setSpokenWords('');
      setSeconds(0);
    }

    // Do NOT overwrite the selected language on restart or retry
    console.log(`[Voice Pipeline] Starting recording. Selected language in mobile: "${activeLanguage}" (isRetry=${isRetry})`);

    liveSpeechService.setListener({
      onPartialTranscript: (liveText) => {
        setTranscript(liveText);
      },
      onFinalTranscript: (finalBatch) => {
        if (finalBatch) {
          const formatted = formatIntelligentTranscript(finalBatch, activeLanguage);
          setTranscript(formatted);
          setSpokenWords(finalBatch);
        }
      },
      onError: (err) => {
        showUserFriendlyAlert('Microphone', err);
        setSpeechState('error');
      },
      onStateChange: (newState) => {
        setSpeechState(newState);
      },
    });

    try {
      await liveSpeechService.start(activeLanguage, isRetry ? '' : transcript);
      setSpeechState('listening');

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setSeconds((prev) => prev + 1);
      }, 1000);
    } catch (e: any) {
      showUserFriendlyAlert('Microphone', e);
      setSpeechState('error');
    }
  };

  const handlePause = () => {
    speechService.triggerHaptic('light');
    liveSpeechService.pause();
    setSpeechState('paused');
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleResume = () => {
    speechService.triggerHaptic('light');
    liveSpeechService.resume();
    setSpeechState('listening');
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setSeconds((prev) => prev + 1);
    }, 1000);
  };

  const runFieldExtraction = async (textToExtract: string) => {
    const audioB64 = liveSpeechService.getLastAudioBase64();
    if (!textToExtract && !audioB64) return;

    setIsExtracting(true);
    try {
      const res = await apiClient.request<{
        field: string;
        value: any;
        source_transcript: string;
        confidence: number;
        needs_confirmation: boolean;
      }>('/voice/extract-field', {
        method: 'POST',
        body: JSON.stringify({
          audio_base64: audioB64 || undefined,
          text_transcript: textToExtract || undefined,
          field: fieldName,
          language: activeLanguage,
          category_hint: categoryHint,
        }),
      });

      if (res?.success && res.data) {
        if (res.data.source_transcript) {
          setSpokenWords(res.data.source_transcript);
        }
        // Preserve user manual edits: never silently overwrite what the user has typed/edited
        if (!hasUserManuallyEdited.current) {
          let valStr = '';
          if (typeof res.data.value === 'object' && res.data.value !== null) {
            if (Array.isArray(res.data.value)) {
              valStr = res.data.value.join(', ');
            } else {
              valStr = Object.entries(res.data.value)
                .map(([k, v]) => `${k}: ${v}`)
                .join(', ');
            }
          } else {
            valStr = String(res.data.value || textToExtract);
          }
          if (valStr.trim()) {
            setTranscript(valStr.trim());
          }
        }
      }
    } catch (e) {
      logDevError('Extract field in LiveSpeechModal', e);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleStopRecordingOnly = async () => {
    speechService.triggerHaptic('light');
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setSpeechState('stopping');
    try {
      const refined = await liveSpeechService.stop(activeLanguage);
      const current = (refined && refined.trim()) || transcript.trim();
      setSpeechState('stopped');
      if (current) {
        setSpokenWords(current);
        if (!hasUserManuallyEdited.current) {
          const formatted = formatIntelligentTranscript(current, activeLanguage);
          setTranscript(formatted);
        }
        // Run field extraction in background so transcription is immediately editable and visible
        runFieldExtraction(current);
      }
    } catch (err) {
      logDevError('Stop recording error', err);
      setSpeechState('stopped');
    }
  };

  const handleStopAndSave = async () => {
    speechService.triggerHaptic('success');
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    let finalized = transcript.trim();
    if (speechState !== 'stopped' && speechState !== 'idle') {
      setSpeechState('stopping');
      try {
        const refined = await liveSpeechService.stop(activeLanguage);
        if (refined && refined.trim()) {
          setSpokenWords(refined.trim());
          if (!hasUserManuallyEdited.current) {
            finalized = formatIntelligentTranscript(refined.trim(), activeLanguage);
            setTranscript(finalized);
          }
        }
      } catch (err) {
        logDevError('Stop and save error', err);
      }
    } else {
      finalized = formatIntelligentTranscript(finalized, activeLanguage);
    }

    stopListeningCleanup();
    onSave(finalized);
    onClose();
  };

  const stopListeningCleanup = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    liveSpeechService.stop(activeLanguage).catch(() => { });
    liveSpeechService.setListener(null);
    setSpeechState('idle');
  };

  const handleCancel = () => {
    speechService.triggerHaptic('light');
    stopListeningCleanup();
    onClose();
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleCancel}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.titleCol}>
              <Text style={styles.fieldLabel}>{fieldLabel}</Text>
              <Text style={styles.fieldPrompt}>
                {fieldPrompt ||
                  (activeLanguage === 'ta'
                    ? 'உங்கள் மொழியில் பேசுங்கள் அல்லது நேரடியாக திருத்தவும்'
                    : activeLanguage === 'hi'
                      ? 'अपनी भाषा में बोलें या सीधे टाइप करके सुधारें'
                      : 'Speak in your language or edit manually')}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={handleCancel}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Language Selector Pills */}
          <View style={styles.langSelectorRow}>
            <Text style={styles.langSelectorLabel}>
              {activeLanguage === 'ta' ? 'பேசும் மொழி:' : activeLanguage === 'hi' ? 'भाषा:' : 'Speech Language:'}
            </Text>
            <View style={styles.langChipsContainer}>
              {[
                { code: 'en', label: 'English' },
                { code: 'ta', label: 'தமிழ்' },
                { code: 'hi', label: 'हिन्दी' },
              ].map((item) => {
                const isSelected = activeLanguage === item.code;
                return (
                  <TouchableOpacity
                    key={item.code}
                    style={[styles.langChip, isSelected && styles.langChipActive]}
                    onPress={() => handleLanguageChange(item.code)}
                    disabled={speechState === 'listening'}
                    accessibilityLabel={`Set speech language to ${item.label}`}
                  >
                    <Text style={[styles.langChipText, isSelected && styles.langChipTextActive]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Active Listening Indicator */}
          <View style={styles.listeningHero}>
            <View style={styles.pulseContainer}>
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    transform: [{ scale: pulseAnim }],
                    borderColor:
                      speechState === 'listening'
                        ? COLORS.terracotta || '#C2410C'
                        : speechState === 'paused'
                          ? '#D97706'
                          : speechState === 'stopped'
                            ? '#059669'
                            : '#9CA3AF',
                  },
                ]}
              />
              <View
                style={[
                  styles.micCore,
                  {
                    backgroundColor:
                      speechState === 'listening'
                        ? COLORS.terracotta || '#C2410C'
                        : speechState === 'paused'
                          ? '#D97706'
                          : speechState === 'stopped'
                            ? '#059669'
                            : '#4B5563',
                  },
                ]}
              >
                <Text style={styles.micEmoji}>
                  {speechState === 'listening' ? '🎙️' : speechState === 'paused' ? '⏸️' : speechState === 'stopped' ? '⏹️' : '🎤'}
                </Text>
              </View>
            </View>

            <View style={styles.statusCol}>
              <Text style={styles.statusText}>
                {speechState === 'listening'
                  ? activeLanguage === 'ta'
                    ? 'நேரலையாக கேட்கிறது...'
                    : activeLanguage === 'hi'
                      ? 'सुन रहा है... बोलिए'
                      : 'Listening live... speak now'
                  : speechState === 'paused'
                    ? activeLanguage === 'ta'
                      ? 'இடைநிறுத்தப்பட்டது'
                      : activeLanguage === 'hi'
                        ? 'विराम दिया गया'
                        : 'Speech Paused'
                    : speechState === 'stopped'
                      ? activeLanguage === 'ta'
                        ? 'பதிவு நிறுத்தப்பட்டது'
                        : activeLanguage === 'hi'
                          ? 'रिकॉर्डिंग बंद हो गई'
                          : 'Recording Stopped'
                      : speechState === 'starting'
                        ? 'Starting microphone...'
                        : speechState === 'stopping'
                          ? activeLanguage === 'ta'
                            ? 'உரை மாற்றப்படுகிறது...'
                            : activeLanguage === 'hi'
                              ? 'आवाज़ पहचानी जा रही है...'
                              : 'Transcribing speech...'
                          : activeLanguage === 'ta'
                            ? 'தொடங்க மைக்ரோஃபோனைத் தட்டவும்'
                            : activeLanguage === 'hi'
                              ? 'शुरू करने के लिए माइक दबाएं'
                              : 'Ready to record'}
              </Text>
              <Text style={styles.timerText}>
                {speechState === 'listening' || speechState === 'paused' ? formatSeconds(seconds) : speechState === 'stopped' ? 'Recording finished' : 'Tap Start to speak'}
              </Text>
            </View>
          </View>

          {/* Live Transcript / Manual Edit Box */}
          <View style={styles.transcriptContainer}>
            <View style={styles.transcriptHeader}>
              <Text style={styles.transcriptHeading}>
                {activeLanguage === 'ta' ? 'அங்கீகரிக்கப்பட்ட உரை (திருத்தலாம்)' : activeLanguage === 'hi' ? 'पहचाना गया टेक्स्ट (संपादन योग्य)' : 'Recognized Words (Editable)'}
              </Text>
              <View style={styles.headerRightActions}>
                {transcript.trim().length > 0 && (
                  <TouchableOpacity
                    style={styles.formatChip}
                    onPress={() => {
                      speechService.triggerHaptic('light');
                      const formatted = formatIntelligentTranscript(transcript, activeLanguage);
                      setTranscript(formatted);
                    }}
                  >
                    <Text style={styles.formatChipText}>
                      {activeLanguage === 'ta' ? '✨ தானியங்கு வடிவம்' : activeLanguage === 'hi' ? '✨ स्वतः प्रारूप' : '✨ Auto-Format'}
                    </Text>
                  </TouchableOpacity>
                )}
                {speechState === 'listening' && (
                  <View style={styles.liveBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.liveBadgeText}>LIVE</Text>
                  </View>
                )}
              </View>
            </View>

            {spokenWords ? (
              <View style={styles.spokenWordsBox}>
                <Text style={styles.spokenWordsLabel}>
                  {activeLanguage === 'ta' ? '🗣️ அசல் பேச்சு:' : activeLanguage === 'hi' ? '🗣️ मूल आवाज़:' : '🗣️ Original Spoken Words:'}
                </Text>
                <Text style={styles.spokenWordsText}>"{spokenWords}"</Text>
              </View>
            ) : null}

            {isExtracting ? (
              <View style={styles.extractingBox}>
                <ActivityIndicator size="small" color={COLORS.terracotta || '#C2410C'} />
                <Text style={styles.extractingText}>
                  {activeLanguage === 'ta' ? 'கைவினை அறிவுத்தளத்துடன் பிரித்தெடுக்கிறது...' : activeLanguage === 'hi' ? 'शिल्प ज्ञानकोश से विश्लेषण जारी...' : 'Extracting & Standardizing via Craft Knowledge Base...'}
                </Text>
              </View>
            ) : null}

            <TextInput
              style={styles.transcriptInput}
              value={transcript}
              onChangeText={(text) => {
                hasUserManuallyEdited.current = true;
                setTranscript(text);
              }}
              placeholder={
                activeLanguage === 'ta'
                  ? 'நீங்கள் பேசும் சொற்கள் இங்கு உடனுக்குடன் தோன்றும் அல்லது தட்டச்சு செய்யலாம்...'
                  : activeLanguage === 'hi'
                    ? 'आपके बोले गए शब्द यहां तुरंत दिखाई देंगे या टाइप कर सकते हैं...'
                    : 'Spoken words stream here in real time or type manually...'
              }
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          {/* Action Controls */}
          <View style={styles.controlsRow}>
            {speechState === 'idle' ? (
              <TouchableOpacity
                style={[styles.actionBtn, styles.startBtn]}
                onPress={() => handleStartRecording(false)}
              >
                <Text style={styles.actionBtnIcon}>🎙️</Text>
                <Text style={styles.startBtnText}>
                  {activeLanguage === 'ta' ? 'பேசத் தொடங்கு' : activeLanguage === 'hi' ? 'बोलना शुरू करें' : 'Start Recording'}
                </Text>
              </TouchableOpacity>
            ) : speechState === 'stopped' ? (
              <TouchableOpacity
                style={[styles.actionBtn, styles.retryBtn]}
                onPress={() => handleStartRecording(true)}
              >
                <Text style={styles.actionBtnIcon}>🔄</Text>
                <Text style={styles.retryBtnText}>
                  {activeLanguage === 'ta' ? 'மீண்டும் பதிவு செய்' : activeLanguage === 'hi' ? 'फिर से रिकॉर्ड करें' : 'Re-record'}
                </Text>
              </TouchableOpacity>
            ) : speechState === 'listening' ? (
              <>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.pauseBtn]}
                  onPress={handlePause}
                >
                  <Text style={styles.actionBtnIcon}>⏸️</Text>
                  <Text style={styles.pauseBtnText}>
                    {activeLanguage === 'ta' ? 'இடைநிறுத்து' : activeLanguage === 'hi' ? 'विराम' : 'Pause'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, styles.stopBtn]}
                  onPress={handleStopRecordingOnly}
                >
                  <Text style={styles.actionBtnIcon}>⏹️</Text>
                  <Text style={styles.stopBtnText}>
                    {activeLanguage === 'ta' ? 'நிறுத்து' : activeLanguage === 'hi' ? 'रोकें' : 'Stop'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : speechState === 'paused' ? (
              <>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.resumeBtn]}
                  onPress={handleResume}
                >
                  <Text style={styles.actionBtnIcon}>▶️</Text>
                  <Text style={styles.resumeBtnText}>
                    {activeLanguage === 'ta' ? 'தொடர்' : activeLanguage === 'hi' ? 'पुनः शुरू' : 'Resume'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, styles.stopBtn]}
                  onPress={handleStopRecordingOnly}
                >
                  <Text style={styles.actionBtnIcon}>⏹️</Text>
                  <Text style={styles.stopBtnText}>
                    {activeLanguage === 'ta' ? 'நிறுத்து' : activeLanguage === 'hi' ? 'रोकें' : 'Stop'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <ActivityIndicator size="small" color={COLORS.terracotta} />
            )}

            <TouchableOpacity
              style={[styles.actionBtn, styles.saveBtn]}
              onPress={handleStopAndSave}
            >
              <Text style={styles.saveBtnText}>
                ✓ {activeLanguage === 'ta' ? 'முடிந்தது / சேமி' : activeLanguage === 'hi' ? 'स्वीकारें व जोड़ें' : 'Done & Accept'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FAF6EE', // Artisan cream surface
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 40 : SPACING.lg,
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
  },
  titleCol: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1C1917',
    fontFamily: 'serif',
  },
  fieldPrompt: {
    fontSize: 12,
    color: '#78716C',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    backgroundColor: '#E7DFC6',
    borderRadius: RADIUS.full,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#44403C',
  },
  listeningHero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#E5DAC8',
    gap: SPACING.md,
  },
  pulseContainer: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pulseRing: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    backgroundColor: 'rgba(194, 65, 12, 0.08)',
  },
  micCore: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  micEmoji: {
    fontSize: 22,
  },
  statusCol: {
    flex: 1,
  },
  statusText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1C1917',
  },
  timerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78716C',
    marginTop: 2,
  },
  transcriptContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#E5DAC8',
    marginBottom: SPACING.lg,
  },
  transcriptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  transcriptHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#78716C',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  formatChip: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  formatChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#92400E',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EF4444',
  },
  liveBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#DC2626',
  },
  transcriptInput: {
    minHeight: 90,
    fontSize: 15,
    lineHeight: 22,
    color: '#1C1917',
    paddingVertical: SPACING.xs,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    gap: 6,
  },
  actionBtnIcon: {
    fontSize: 16,
  },
  startBtn: {
    flex: 1,
    backgroundColor: COLORS.terracotta || '#C2410C',
  },
  startBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  retryBtn: {
    flex: 1,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  retryBtnText: {
    color: '#92400E',
    fontWeight: '700',
    fontSize: 14,
  },
  pauseBtn: {
    flex: 1,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  pauseBtnText: {
    color: '#92400E',
    fontWeight: '700',
    fontSize: 14,
  },
  resumeBtn: {
    flex: 1,
    backgroundColor: '#E0F2FE',
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  resumeBtnText: {
    color: '#0369A1',
    fontWeight: '700',
    fontSize: 14,
  },
  stopBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingHorizontal: 12,
  },
  stopBtnText: {
    color: '#374151',
    fontWeight: '700',
    fontSize: 14,
  },
  saveBtn: {
    flex: 1.2,
    backgroundColor: COLORS.deepGreen || '#1B4D3E',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  spokenWordsBox: {
    backgroundColor: '#F5EBE1',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: '#E8D5C4',
  },
  spokenWordsLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8C3D28',
    marginBottom: 2,
  },
  spokenWordsText: {
    fontSize: 13,
    color: '#4A3B32',
    fontStyle: 'italic',
  },
  extractingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.sm,
  },
  extractingText: {
    fontSize: 12,
    color: '#B45309',
    fontWeight: '600',
  },
  langSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    backgroundColor: '#F3EBDD',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2D5C3',
  },
  langSelectorLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#78716C',
    marginRight: 6,
  },
  langChipsContainer: {
    flexDirection: 'row',
    gap: 6,
  },
  langChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6C7B2',
  },
  langChipActive: {
    backgroundColor: COLORS.terracotta || '#C2410C',
    borderColor: COLORS.terracotta || '#C2410C',
  },
  langChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#57534E',
  },
  langChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
