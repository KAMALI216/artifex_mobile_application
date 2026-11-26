import { Platform } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import { apiClient } from './api';
import { logDevError } from './userFriendlyErrors';

export type SpeechState =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'paused'
  | 'stopping'
  | 'stopped'
  | 'error';

export interface LiveSpeechListener {
  onPartialTranscript?: (partial: string) => void;
  onFinalTranscript?: (final: string) => void;
  onError?: (error: string) => void;
  onStateChange?: (state: SpeechState) => void;
}

const LANGUAGE_LOCALE_MAP: Record<string, string> = {
  hi: 'hi-IN',
  ta: 'ta-IN',
  en: 'en-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
};

class LiveSpeechService {
  private state: SpeechState = 'idle';
  private listener: LiveSpeechListener | null = null;
  private currentLanguage: string = 'en';

  // Web Speech API recognition instance
  private webRecognition: any = null;

  // Native recording instance via expo-av
  private nativeRecording: Audio.Recording | null = null;
  private interimTimer: ReturnType<typeof setInterval> | null = null;
  private finalTranscriptAccumulated: string = '';
  private lastAudioBase64: string = '';

  public setListener(listener: LiveSpeechListener | null) {
    this.listener = listener;
  }

  public getState(): SpeechState {
    return this.state;
  }

  public isStopped(): boolean {
    return this.state === 'stopped' || this.state === 'idle';
  }

  public getLastAudioBase64(): string {
    return this.lastAudioBase64;
  }

  public setLanguage(lang: string): void {
    if (lang && lang.trim()) {
      const clean = lang.trim().toLowerCase();
      if (clean.startsWith('ta')) this.currentLanguage = 'ta';
      else if (clean.startsWith('hi')) this.currentLanguage = 'hi';
      else if (clean.startsWith('en')) this.currentLanguage = 'en';
      else this.currentLanguage = clean;
      console.log(`[Voice Pipeline] liveSpeechService.setLanguage("${lang}") -> currentLanguage="${this.currentLanguage}"`);
    }
  }

  public getLanguage(): string {
    return this.currentLanguage || 'en';
  }

  private setState(newState: SpeechState) {
    this.state = newState;
    this.listener?.onStateChange?.(newState);
  }

  /**
   * Resets speech state back to idle.
   */
  public reset(): void {
    if (this.interimTimer) {
      clearInterval(this.interimTimer);
      this.interimTimer = null;
    }
    this.lastAudioBase64 = '';
    this.finalTranscriptAccumulated = '';
    this.state = 'idle';
    this.listener?.onStateChange?.('idle');
  }

  /**
   * Starts live speech-to-text recognition with real-time partial streaming.
   * Only begins when explicitly invoked by user action.
   */
  public async start(languageCode?: string, baseExistingText = ''): Promise<void> {
    // Prevent multiple simultaneous recording instances
    if (this.state === 'listening' || this.state === 'starting') {
      return;
    }

    this.setState('starting');

    if (languageCode && languageCode.trim()) {
      const clean = languageCode.trim().toLowerCase();
      if (clean.startsWith('ta')) this.currentLanguage = 'ta';
      else if (clean.startsWith('hi')) this.currentLanguage = 'hi';
      else if (clean.startsWith('en')) this.currentLanguage = 'en';
      else this.currentLanguage = clean;
    } else if (!this.currentLanguage) {
      this.currentLanguage = 'en';
    }

    console.log(`[Voice Pipeline] Selected language in mobile: "${this.currentLanguage}"`);
    const targetLocale = LANGUAGE_LOCALE_MAP[this.currentLanguage] || 'en-IN';
    this.finalTranscriptAccumulated = baseExistingText ? baseExistingText.trim() + ' ' : '';
    this.lastAudioBase64 = '';

    // Check if browser/Web Speech API is available
    const hasWebSpeech =
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

    if (hasWebSpeech) {
      try {
        const SpeechRecognition =
          (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        this.webRecognition = new SpeechRecognition();
        this.webRecognition.continuous = true;
        this.webRecognition.interimResults = true;
        this.webRecognition.lang = targetLocale;

        this.webRecognition.onresult = (event: any) => {
          if (this.state !== 'listening') return;

          let interimTranscript = '';
          let finalBatch = '';

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const result = event.results[i];
            if (result.isFinal) {
              finalBatch += result[0].transcript;
            } else {
              interimTranscript += result[0].transcript;
            }
          }

          if (finalBatch) {
            this.finalTranscriptAccumulated += finalBatch.trim() + ' ';
            this.listener?.onFinalTranscript?.(this.finalTranscriptAccumulated.trim());
          }

          const combinedLive = (this.finalTranscriptAccumulated + interimTranscript).trim();
          this.listener?.onPartialTranscript?.(combinedLive);
        };

        this.webRecognition.onerror = (event: any) => {
          logDevError('WebSpeech onerror', event.error);
          this.listener?.onError?.(event.error || 'Speech recognition error.');
          this.setState('error');
        };

        this.webRecognition.onend = () => {
          // STRICT RULE: Never automatically restart if stopping, stopped, paused, or idle
          if (this.state === 'listening') {
            try {
              this.webRecognition.start();
            } catch {
              this.setState('stopped');
            }
          }
        };

        this.webRecognition.start();
        this.setState('listening');
        return;
      } catch (e: any) {
        logDevError('Failed to initialize Web Speech API', e);
      }
    }

    // Native Engine (Android/iOS via expo-av with live interim streaming)
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        this.listener?.onError?.('Microphone permission denied.');
        this.setState('error');
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      this.nativeRecording = recording;
      const initialUri = recording.getURI();
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.log(`[Voice Pipeline] Recording started. URI: ${initialUri || 'pending'}`);
      }
      this.setState('listening');

      this.lastAudioBase64 = '';
    } catch (err: any) {
      logDevError('Native microphone start error', err);
      this.listener?.onError?.(err?.message || 'Could not start audio recording.');
      this.setState('error');
    }
  }

  /**
   * Pauses listening without clearing recognized text.
   */
  public pause(): void {
    if (this.state !== 'listening') return;
    this.setState('paused');

    if (this.interimTimer) {
      clearInterval(this.interimTimer);
      this.interimTimer = null;
    }

    if (this.webRecognition) {
      try {
        this.webRecognition.stop();
      } catch {
        // Ignored
      }
    }
  }

  /**
   * Resumes listening explicitly after user tap, preserving previously captured text.
   */
  public resume(): void {
    if (this.state !== 'paused') return;
    this.setState('listening');
    this.start(this.currentLanguage, this.finalTranscriptAccumulated);
  }

  /**
   * Stops listening completely, releases recording resources,
   * cancels all timers, and transitions to 'stopped'.
   * Never restarts automatically.
   */
  public async stop(overrideLanguage?: string): Promise<string> {
    if (overrideLanguage && overrideLanguage.trim()) {
      const clean = overrideLanguage.trim().toLowerCase();
      if (clean.startsWith('ta')) this.currentLanguage = 'ta';
      else if (clean.startsWith('hi')) this.currentLanguage = 'hi';
      else if (clean.startsWith('en')) this.currentLanguage = 'en';
      else this.currentLanguage = clean;
    }

    if (this.state === 'stopped' || this.state === 'idle') {
      return this.finalTranscriptAccumulated.trim();
    }

    this.setState('stopping');

    if (this.interimTimer) {
      clearInterval(this.interimTimer);
      this.interimTimer = null;
    }

    // Detach and clean Web Speech API
    if (this.webRecognition) {
      try {
        this.webRecognition.onresult = null;
        this.webRecognition.onerror = null;
        this.webRecognition.onend = null;
        this.webRecognition.stop();
      } catch {
        // Ignored
      }
      this.webRecognition = null;
    }

    // Stop and unload native recording resource
    let finalRecordedAudioUri: string | null = null;
    if (this.nativeRecording) {
      const rec = this.nativeRecording;
      this.nativeRecording = null;
      try {
        await rec.stopAndUnloadAsync();
        finalRecordedAudioUri = rec.getURI();
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
          console.log(`[Voice Pipeline] Recording file URI created: ${finalRecordedAudioUri}`);
        }
      } catch (err) {
        logDevError('Stop native recording', err);
      }
    }

    // Read recorded audio bytes into base64 and request clean transcription
    if (finalRecordedAudioUri && Platform.OS !== 'web') {
      try {
        const fileInfo = await FileSystem.getInfoAsync(finalRecordedAudioUri);
        const fileSize = fileInfo.exists && typeof fileInfo.size === 'number' ? fileInfo.size : 0;
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
          console.log(`[Voice Pipeline] Audio file size: ${fileSize} bytes`);
        }

        if (!fileInfo.exists || fileSize < 100) {
          if (typeof __DEV__ !== 'undefined' && __DEV__) {
            console.warn(`[Voice Pipeline] Recording file empty or missing (size=${fileSize}). Skipping backend ASR.`);
          }
          this.listener?.onError?.('No audio detected. Please speak closer to the microphone.');
        } else {
          const base64Audio = await FileSystem.readAsStringAsync(finalRecordedAudioUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          this.lastAudioBase64 = base64Audio;

          const filename = finalRecordedAudioUri.split('/').pop() || 'recording.m4a';
          let mimeType = 'audio/m4a';
          const lowerUri = finalRecordedAudioUri.toLowerCase();
          if (lowerUri.endsWith('.wav')) {
            mimeType = 'audio/wav';
          } else if (lowerUri.endsWith('.mp3')) {
            mimeType = 'audio/mp3';
          } else if (lowerUri.endsWith('.mp4')) {
            mimeType = 'audio/mp4';
          } else if (lowerUri.endsWith('.aac')) {
            mimeType = 'audio/aac';
          } else if (lowerUri.endsWith('.3gp') || lowerUri.endsWith('.3gpp')) {
            mimeType = 'audio/3gpp';
          } else if (lowerUri.endsWith('.ogg')) {
            mimeType = 'audio/ogg';
          } else if (lowerUri.endsWith('.webm')) {
            mimeType = 'audio/webm';
          }

          console.log(`[Voice Pipeline] Selected language in mobile: "${this.currentLanguage}"`);
          console.log(`[Voice Pipeline] preferred_language sent to backend: "${this.currentLanguage}"`);

          const res = await apiClient.request<{
            transcript: string;
            detected_language?: string;
            asr_confidence?: number;
            asr_model?: string;
          }>('/voice/transcribe', {
            method: 'POST',
            timeoutMs: 30000,
            body: JSON.stringify({
              audio_base64: base64Audio,
              preferred_language: this.currentLanguage,
              mime_type: mimeType,
              filename,
            }),
          });

          if (res?.success && res.data?.transcript && res.data.transcript.trim()) {
            const returnedTranscript = res.data.transcript.trim();
            console.log(
              `[Voice Pipeline] Actual transcript returned: "${returnedTranscript}" (model=${res.data.asr_model || 'asr'}, lang=${res.data.detected_language || this.currentLanguage})`
            );
            this.finalTranscriptAccumulated = returnedTranscript;
          } else {
            console.warn(
              `[Voice Pipeline] ASR returned empty transcript or error: ${res?.error || 'No speech recognized'}`
            );
          }
        }
      } catch (err: any) {
        logDevError('Native audio read or transcription note', err);
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
          console.warn(`[Voice Pipeline] Error with cause: ${err?.message || String(err)}`);
        }
      }
    }

    this.setState('stopped');

    const finalResult = this.finalTranscriptAccumulated.trim();
    this.listener?.onFinalTranscript?.(finalResult);
    return finalResult;
  }
}

export const liveSpeechService = new LiveSpeechService();
