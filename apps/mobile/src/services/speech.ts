import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const LOCALE_SPEECH_MAP: Record<string, string> = {
  hi: 'hi-IN',
  en: 'en-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  or: 'or-IN',
  pa: 'pa-IN',
};

class SpeechService {
  private isSpeakingState = false;

  public async speak(text: string, languageCode = 'hi'): Promise<void> {
    if (!text || text.trim() === '') return;

    const voiceLang = LOCALE_SPEECH_MAP[languageCode] || languageCode || 'hi-IN';

    try {
      if (Platform.OS !== 'web' && typeof Speech?.stop === 'function') {
        await Speech.stop();
      }
      this.isSpeakingState = true;

      if (typeof Speech?.speak === 'function') {
        Speech.speak(text, {
          language: voiceLang,
          pitch: 1.0,
          rate: 0.9, // Slightly slower for low-literacy clarity
          onDone: () => {
            this.isSpeakingState = false;
          },
          onError: () => {
            this.isSpeakingState = false;
          },
        });
      }
    } catch {
      this.isSpeakingState = false;
    }
  }

  public async stop(): Promise<void> {
    try {
      this.isSpeakingState = false;
      await Speech.stop();
    } catch {
      // Ignored
    }
  }

  public isSpeaking(): boolean {
    return this.isSpeakingState;
  }

  public async triggerHaptic(
    type: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' = 'light'
  ): Promise<void> {
    if (Platform.OS === 'web') return;

    try {
      switch (type) {
        case 'light':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          break;
        case 'medium':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          break;
        case 'heavy':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          break;
        case 'success':
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          break;
        case 'warning':
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          break;
        case 'error':
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          break;
      }
    } catch {
      // Graceful degradation on unsupported devices
    }
  }
}

export const speechService = new SpeechService();
