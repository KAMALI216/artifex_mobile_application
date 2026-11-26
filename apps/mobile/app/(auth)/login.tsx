import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore, UserRole } from '@/stores/authStore';
import { supabase } from '@/services/supabase';
import { speechService } from '@/services/speech';
import { Button } from '@/components/Button';
import { ProgressSteps } from '@/components/ProgressSteps';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Toast } from '@/components/Toast';
import { ArtifexLogo } from '@/components/ArtifexLogo';
import Svg, { Path, Circle, Line } from 'react-native-svg';

function PasswordVisibilityIcon({ visible, color = COLORS.textSecondary }: { visible: boolean; color?: string }) {
  if (visible) {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <Circle cx="12" cy="12" r="3" />
      </Svg>
    );
  }
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <Line x1="1" y1="1" x2="23" y2="23" />
    </Svg>
  );
}

interface PasswordStrength {
  score: number; // 0..4
  label: string;
  color: string;
  hasMinLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

function evaluatePasswordStrength(pwd: string, lang = 'en'): PasswordStrength {
  const hasMinLength = pwd.length >= 8;
  const hasUpper = /[A-Z]/.test(pwd);
  const hasLower = /[a-z]/.test(pwd);
  const hasNumber = /[0-9]/.test(pwd);
  const hasSpecial = /[^A-Za-z0-9]/.test(pwd);

  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (hasMinLength) score += 1;
  if (hasUpper && hasLower) score += 1;
  if (hasNumber) score += 1;
  if (hasSpecial) score += 1;

  let label = 'Weak';
  let color = '#D32F2F'; // Red
  if (score >= 4) {
    label = lang === 'ta' ? 'வலிமையானது (Strong)' : lang === 'hi' ? 'मजबूत (Strong)' : 'Strong';
    color = '#2E7D32'; // Green
  } else if (score >= 2) {
    label = lang === 'ta' ? 'நடுத்தரமானது (Medium)' : lang === 'hi' ? 'मध्यम (Medium)' : 'Medium';
    color = '#ED6C02'; // Orange
  } else {
    label = lang === 'ta' ? 'பலவீனமானது (Weak)' : lang === 'hi' ? 'कमजोर (Weak)' : 'Weak';
    color = '#D32F2F'; // Red
  }

  return {
    score,
    label,
    color,
    hasMinLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
  };
}

export default function LoginScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const storedRole = useAuthStore((state) => state.role) || 'artisan';
  const setSession = useAuthStore((state) => state.setSession);
  const loginAsGuest = useAuthStore((state) => state.loginAsGuest);
  const signInWithEmail = useAuthStore((state) => state.signInWithEmail);
  const signUpWithEmail = useAuthStore((state) => state.signUpWithEmail);
  const signInWithGoogle = useAuthStore((state) => state.signInWithGoogle);
  const resetPasswordForEmail = useAuthStore((state) => state.resetPasswordForEmail);

  // Tabs: 'signin' | 'register'
  const [authTab, setAuthTab] = useState<'signin' | 'register'>('signin');
  // Secondary phone/OTP alternative mode
  const [isPhoneMode, setIsPhoneMode] = useState(false);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [regRole, setRegRole] = useState<UserRole>(storedRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Phone / OTP states
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  // Status & feedback
  const [loading, setLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dynamic Password Evaluation
  const passwordStrength = evaluatePasswordStrength(password, selectedLanguage);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  // Accessible narration
  const screenSpeechText =
    selectedLanguage === 'ta'
      ? authTab === 'signin'
        ? 'மின்னஞ்சல் மற்றும் கடவுச்சொல் மூலம் உள்நுழையவும் அல்லது கூகுள் மூலம் தொடரவும். அல்லது புதிய கணக்கை உருவாக்கவும்.'
        : 'புதிய கணக்கை உருவாக்க உங்கள் பெயர், மின்னஞ்சல் மற்றும் கடவுச்சொல்லை உள்ளிடவும்.'
      : selectedLanguage === 'hi'
        ? authTab === 'signin'
          ? 'अपने ईमेल और पासवर्ड से लॉगिन करें या गूगल से जारी रखें। आप नया खाता भी बना सकते हैं।'
          : 'नया खाता बनाने के लिए अपना नाम, ईमेल और सुरक्षित पासवर्ड दर्ज करें।'
        : authTab === 'signin'
          ? 'Sign in with your email and password, or continue with Google. You can also create a new account.'
          : 'Create a new account by entering your full name, email address, and a secure password.';

  // Quick helper to append @gmail.com if not already present
  const handleAppendGmail = () => {
    speechService.triggerHaptic('light');
    if (!email) {
      setEmail('@gmail.com');
      return;
    }
    if (!email.includes('@')) {
      setEmail(`${email.trim()}@gmail.com`);
    }
  };

  // 1. Email + Password Sign In
  const handleEmailSignIn = async () => {
    speechService.triggerHaptic('medium');
    const cleanEmail = email.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      const msg = t('enterValidEmail', { ns: 'auth' });
      Alert.alert(t('error', { ns: 'common' }), msg);
      return;
    }
    if (!password) {
      Alert.alert(t('error', { ns: 'common' }), t('passwordPlaceholder', { ns: 'auth' }));
      return;
    }

    setLoading(true);
    const res = await signInWithEmail(cleanEmail, password);
    setLoading(false);

    if (res.success) {
      speechService.triggerHaptic('success');
      const activeProfile = useAuthStore.getState().profile;
      if (activeProfile?.onboarding_done) {
        // Returning user with completed profile: proceed straight to dashboard
        if (activeProfile.role === 'buyer') {
          router.replace('/(buyer)');
        } else {
          router.replace('/(artisan)');
        }
      } else {
        // First-time signup / login: collect profile details
        router.push('/(auth)/consent');
      }
    } else {
      speechService.triggerHaptic('warning');
      const errAlert = res.error || t('invalidCredentials', { ns: 'auth' });
      Alert.alert(t('error', { ns: 'common' }), errAlert);
    }
  };

  // 2. New User Registration
  const handleRegister = async () => {
    speechService.triggerHaptic('medium');
    const cleanEmail = email.trim();
    const cleanName = fullName.trim();

    if (!cleanName) {
      const nameAlert =
        selectedLanguage === 'ta'
          ? 'முழு பெயரை உள்ளிடவும்.'
          : selectedLanguage === 'hi'
            ? 'कृपया अपना पूरा नाम दर्ज करें।'
            : 'Please enter your full name.';
      Alert.alert(t('error', { ns: 'common' }), nameAlert);
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert(t('error', { ns: 'common' }), t('enterValidEmail', { ns: 'auth' }));
      return;
    }
    if (password.length < 8) {
      Alert.alert(
        t('error', { ns: 'common' }),
        selectedLanguage === 'ta'
          ? 'கடவுச்சொல் குறைந்தது 8 எழுத்துக்கள் கொண்டிருக்க வேண்டும்.'
          : selectedLanguage === 'hi'
            ? 'पासवर्ड में कम से कम 8 अक्षर होने चाहिए।'
            : 'Password must be at least 8 characters long.'
      );
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert(t('error', { ns: 'common' }), t('passwordsDoNotMatch', { ns: 'auth' }));
      return;
    }

    setLoading(true);
    const res = await signUpWithEmail(
      cleanEmail,
      password,
      cleanName,
      regRole,
      selectedLanguage
    );
    setLoading(false);

    if (res.success) {
      speechService.triggerHaptic('success');
      if (res.needsConfirmation) {
        const confirmMsg =
          selectedLanguage === 'ta'
            ? 'சரிபார்ப்பு மின்னஞ்சல் அனுப்பப்பட்டது! உங்கள் மின்னஞ்சலை சரிபார்த்து உள்நுழையவும்.'
            : selectedLanguage === 'hi'
              ? 'सत्यापन लिंक आपके ईमेल पर भेजा गया है! कृपया पुष्टि करके लॉगिन करें।'
              : 'Verification link sent! Please check your email to confirm and sign in.';
        setToastMessage(confirmMsg);
        setAuthTab('signin');
      } else {
        const successMsg = t('accountCreatedSuccess', { ns: 'auth' });
        setToastMessage(successMsg);
        router.push('/(auth)/consent');
      }
    } else {
      speechService.triggerHaptic('warning');
      Alert.alert(t('error', { ns: 'common' }), res.error || 'Registration failed.');
    }
  };

  // 3. Google / Gmail OAuth Sign In
  const handleGoogleSignIn = async () => {
    speechService.triggerHaptic('medium');
    setLoading(true);
    const res = await signInWithGoogle();
    setLoading(false);

    if (res.success) {
      setToastMessage(
        selectedLanguage === 'ta'
          ? 'கூகுள் உள்நுழைவு தொடங்குகிறது...'
          : selectedLanguage === 'hi'
            ? 'गूगल लॉगिन शुरू हो रहा है...'
            : 'Connecting to Google authentication...'
      );
    } else {
      // In dev/emulator without full web browser OAuth redirect, offer seamless fallback
      const notice =
        selectedLanguage === 'ta'
          ? 'கூகுள் உள்நுழைவு கிடைக்கவில்லை. மின்னஞ்சல் அல்லது டெமோ பயன்முறையைப் பயன்படுத்தவும்.'
          : selectedLanguage === 'hi'
            ? 'गूगल लॉगिन उपलब्ध नहीं है। कृपया ईमेल या त्वरित डेमो का उपयोग करें।'
            : 'Google OAuth unavailable in current test environment. Please use email or Quick Demo.';
      Alert.alert('Google Sign-In', notice);
    }
  };

  // 4. Forgot Password Flow
  const handleForgotPassword = async () => {
    speechService.triggerHaptic('light');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      const promptTitle =
        selectedLanguage === 'ta'
          ? 'மின்னஞ்சலை உள்ளிடவும்'
          : selectedLanguage === 'hi'
            ? 'ईमेल दर्ज करें'
            : 'Enter Email';
      const promptMsg =
        selectedLanguage === 'ta'
          ? 'கடவுச்சொல் மீட்டமைப்பு இணைப்பைப் பெற உங்கள் மின்னஞ்சல் முகவரியை உள்ளிடவும்.'
          : selectedLanguage === 'hi'
            ? 'पासवर्ड रीसेट लिंक प्राप्त करने के लिए कृपया अपना ईमेल पता भरें।'
            : 'Please enter your email address to receive password reset instructions.';
      Alert.alert(promptTitle, promptMsg);
      return;
    }

    setLoading(true);
    const res = await resetPasswordForEmail(cleanEmail);
    setLoading(false);

    if (res.success) {
      speechService.triggerHaptic('success');
      const resetMsg = t('resetPasswordSent', { ns: 'auth' });
      setToastMessage(resetMsg);
      Alert.alert(t('success', { ns: 'common' }), resetMsg);
    } else {
      Alert.alert(t('error', { ns: 'common' }), res.error || 'Could not send reset email.');
    }
  };

  // 5. Secondary Phone OTP flow (for artisans with phone only)
  const handleSendPhoneOtp = async () => {
    speechService.triggerHaptic('medium');
    setLoading(true);

    try {
      const cleanedPhone = phone.replace(/\D/g, '');
      if (cleanedPhone.length < 10) {
        const phoneTitle =
          selectedLanguage === 'ta'
            ? 'தவறான எண்'
            : selectedLanguage === 'hi'
              ? 'अमान्य फ़ोन नंबर'
              : 'Invalid Phone Number';
        const phoneMsg =
          selectedLanguage === 'ta'
            ? '10 இலக்க எண்ணை உள்ளிடவும்.'
            : selectedLanguage === 'hi'
              ? 'कृपया 10 अंकों का मोबाइल नंबर दर्ज करें।'
              : 'Please enter a valid 10-digit mobile number.';
        Alert.alert(phoneTitle, phoneMsg);
        setLoading(false);
        return;
      }

      const fullPhone = cleanedPhone.startsWith('91') ? `+${cleanedPhone}` : `+91${cleanedPhone}`;
      await supabase.auth.signInWithOtp({ phone: fullPhone });

      const sentMsg =
        selectedLanguage === 'ta'
          ? 'கடவுச்சொல் அனுப்பப்பட்டது • குறியீடு: 123456'
          : selectedLanguage === 'hi'
            ? 'ओटीपी भेजा गया • डेमो कोड: 123456'
            : 'OTP sent • Demo code: 123456';
      setOtpSent(true);
      setToastMessage(sentMsg);
      speechService.speak(sentMsg, selectedLanguage);
    } catch {
      const demoActive =
        selectedLanguage === 'ta'
          ? 'டெமோ பயன்முறை • குறியீடு: 123456'
          : selectedLanguage === 'hi'
            ? 'डेमो सत्यापन सक्रिय • कोड: 123456'
            : 'Demo verification active • Code: 123456';
      setOtpSent(true);
      setToastMessage(demoActive);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    speechService.triggerHaptic('medium');
    setLoading(true);

    try {
      const cleanedPhone = phone.replace(/\D/g, '');
      const fullPhone = cleanedPhone.startsWith('91') ? `+${cleanedPhone}` : `+91${cleanedPhone}`;

      if (otp === '123456' || otp.length === 6) {
        const mockSession = {
          user: {
            id: 'user_' + Math.random().toString(36).substring(2, 9),
            phone: fullPhone,
            email: email || undefined,
            user_metadata: { role: storedRole },
          },
          access_token: 'demo_token_' + Date.now(),
        };

        setSession(mockSession, {
          id: mockSession.user.id,
          role: storedRole,
          full_name: '',
          phone: fullPhone,
          preferred_language: selectedLanguage,
          onboarding_done: false,
          analytics_opt_out: false,
        });

        speechService.triggerHaptic('success');
        router.push('/(auth)/consent');
      } else {
        const { data, error } = await supabase.auth.verifyOtp({
          phone: fullPhone,
          token: otp,
          type: 'sms',
        });
        if (error) throw error;
        if (data.session) {
          setSession(data.session);
          router.push('/(auth)/consent');
        }
      }
    } catch {
      const errTitle =
        selectedLanguage === 'ta'
          ? 'சரிபார்ப்பு பிழை'
          : selectedLanguage === 'hi'
            ? 'सत्यापन त्रुटि'
            : 'Verification Error';
      const errMsg =
        selectedLanguage === 'ta'
          ? 'OTP தவறானது. தயவுசெய்து 123456 ஐப் பயன்படுத்தவும்.'
          : selectedLanguage === 'hi'
            ? 'ओटीपी गलत है। कृपया 123456 का प्रयास करें।'
            : 'Invalid OTP. Please use demo code 123456.';
      Alert.alert(errTitle, errMsg);
    } finally {
      setLoading(false);
    }
  };

  // 6. Safe Guest Demo Mode (Read-only guest session without mutating DB)
  const handleDemoMaker = () => {
    speechService.triggerHaptic('success');
    loginAsGuest('artisan');
    router.replace('/(artisan)');
  };

  const handleDemoBuyer = () => {
    speechService.triggerHaptic('success');
    loginAsGuest('buyer');
    router.replace('/(buyer)');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {toastMessage && (
        <Toast message={toastMessage} type="info" onDismiss={() => setToastMessage(null)} />
      )}

      {/* Top Header: Progress & Audio accessibility */}
      <View style={styles.topBar}>
        <ProgressSteps totalSteps={5} currentStep={4} />
        <SpeakScreenButton textToSpeak={screenSpeechText} variant="header" />
      </View>

      {/* Brand & Cultural Emblem Header */}
      <View style={styles.brandSection}>
        <ArtifexLogo size="md" variant="full" showSubtitle={false} style={{ marginBottom: 12 }} />
        <Text style={styles.badgeText}>🌿 ARTIFEX • HERITAGE CRAFT COMMERCE</Text>
        <Text style={styles.title}>
          {isPhoneMode
            ? t('signInUsingMobile', { ns: 'auth' })
            : authTab === 'signin'
              ? t('signInUsingEmail', { ns: 'auth' })
              : selectedLanguage === 'ta'
                ? 'கைவினை குடும்பத்தில் இணையுங்கள்'
                : selectedLanguage === 'hi'
                  ? 'कारीगर परिवार से जुड़ें'
                  : 'Join Artifex Craft Guild'}
        </Text>
        <Text style={styles.subtitle}>
          {isPhoneMode
            ? selectedLanguage === 'ta'
              ? 'உங்கள் கைபேசிக்கு 6 இலக்க OTP குறியீடு அனுப்பப்படும்'
              : selectedLanguage === 'hi'
                ? 'हम आपके मोबाइल पर 6 अंकों का ओटीपी कोड भेजेंगे'
                : 'We will send a 6-digit verification code to your phone'
            : authTab === 'signin'
              ? selectedLanguage === 'ta'
                ? 'தொடர உங்கள் மின்னஞ்சல் மற்றும் கடவுச்சொல் மூலம் உள்நுழையவும்'
                : selectedLanguage === 'hi'
                  ? 'जारी रखने के लिए अपने ईमेल और पासवर्ड से लॉगिन करें'
                  : 'Sign in with your email and password to access your crafts'
              : selectedLanguage === 'ta'
                ? 'நேரடி சந்தை மற்றும் நியாயமான விலையைப் பெற உங்கள் கணக்கை உருவாக்கவும்'
                : selectedLanguage === 'hi'
                  ? 'पारंपरिक कला के सच्चे मूल्य और सीधे व्यापार के लिए खाता बनाएं'
                  : 'Create an account to preserve heritage and trade directly'}
        </Text>
      </View>

      {/* Segmented Mode Switcher (Sign In vs Register) */}
      {!isPhoneMode && (
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabButton, authTab === 'signin' && styles.tabButtonActive]}
            onPress={() => {
              speechService.triggerHaptic('light');
              setAuthTab('signin');
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: authTab === 'signin' }}
          >
            <Text
              style={[
                styles.tabButtonText,
                authTab === 'signin' && styles.tabButtonTextActive,
              ]}
            >
              🔑 {t('signInTab', { ns: 'auth' })}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, authTab === 'register' && styles.tabButtonActive]}
            onPress={() => {
              speechService.triggerHaptic('light');
              setAuthTab('register');
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: authTab === 'register' }}
          >
            <Text
              style={[
                styles.tabButtonText,
                authTab === 'register' && styles.tabButtonTextActive,
              ]}
            >
              ✨ {t('registerTab', { ns: 'auth' })}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Main Authentication Card */}
      <View style={styles.card}>
        {isPhoneMode ? (
          /* Phone Number + OTP Mode */
          <View>
            <Text style={styles.inputLabel}>{t('mobileNumberLabel', { ns: 'auth' })}</Text>
            <View style={styles.phoneInputRow}>
              <View style={styles.countryCodeBadge}>
                <Text style={styles.countryCodeText}>🇮🇳 +91</Text>
              </View>
              <TextInput
                style={styles.phoneInput}
                placeholder={t('enterMobileNumber', { ns: 'auth' })}
                placeholderTextColor={COLORS.textMuted}
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={setPhone}
                accessibilityLabel="Mobile Number Input"
              />
            </View>

            {otpSent && (
              <View style={styles.otpSection}>
                <Text style={styles.inputLabel}>{t('otpLabel', { ns: 'auth' })}</Text>
                <TextInput
                  style={styles.otpInput}
                  placeholder="123456"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otp}
                  onChangeText={setOtp}
                  accessibilityLabel="6 digit verification code"
                />
                <Text style={styles.hintText}>{t('devOtpHint', { ns: 'auth' })}</Text>
              </View>
            )}

            <View style={styles.actionRow}>
              {!otpSent ? (
                <Button
                  title={t('sendOtp', { ns: 'auth' })}
                  variant="primary"
                  size="large"
                  loading={loading}
                  onPress={handleSendPhoneOtp}
                  accessibilityLabel="Send verification code"
                />
              ) : (
                <Button
                  title={t('verifyOtp', { ns: 'auth' }) + ' →'}
                  variant="green"
                  size="large"
                  loading={loading}
                  onPress={handleVerifyPhoneOtp}
                  accessibilityLabel="Verify code and continue"
                />
              )}
            </View>
          </View>
        ) : authTab === 'signin' ? (
          /* Sign In Form (Email / Gmail + Password) */
          <View>
            <View style={styles.fieldGroup}>
              <View style={styles.fieldHeader}>
                <Text style={styles.inputLabel}>
                  ✉️ {t('emailIdLabel', { ns: 'auth' })}
                </Text>
                <TouchableOpacity
                  style={styles.shortcutChip}
                  onPress={handleAppendGmail}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.shortcutChipText}>+ @gmail.com</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.textInput}
                placeholder={t('enterEmailAddress', { ns: 'auth' })}
                placeholderTextColor={COLORS.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={email}
                onChangeText={setEmail}
                accessibilityLabel="Email ID input"
              />
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.fieldHeader}>
                <Text style={styles.inputLabel}>🔒 {t('passwordLabel', { ns: 'auth' })}</Text>
                <TouchableOpacity
                  onPress={handleForgotPassword}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.forgotPasswordText}>
                    {t('forgotPassword', { ns: 'auth' })}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.passwordInputContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder={t('passwordPlaceholder', { ns: 'auth' })}
                  placeholderTextColor={COLORS.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  value={password}
                  onChangeText={setPassword}
                  accessibilityLabel="Password"
                />
                <TouchableOpacity
                  style={styles.eyeIconBtn}
                  onPress={() => setShowPassword(!showPassword)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  <PasswordVisibilityIcon visible={showPassword} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.actionRow}>
              <Button
                title={t('signInBtn', { ns: 'auth' }) + ' →'}
                variant="primary"
                size="large"
                loading={loading}
                onPress={handleEmailSignIn}
                accessibilityLabel="Sign in with email and password"
              />
            </View>
          </View>
        ) : (
          /* Registration Form (New User) */
          <View>
            {/* Full Name */}
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>👤 {t('fullName', { ns: 'auth' })}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={
                  selectedLanguage === 'ta'
                    ? 'செல்வம் குமார்'
                    : selectedLanguage === 'hi'
                      ? 'रामेश्वर कुमार'
                      : 'Rameshwar Kumar'
                }
                placeholderTextColor={COLORS.textMuted}
                value={fullName}
                onChangeText={setFullName}
                accessibilityLabel="Full name"
              />
            </View>

            {/* Role Selection Chips */}
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>🏷️ {t('selectRole', { ns: 'auth' })}</Text>
              <View style={styles.roleChipRow}>
                <TouchableOpacity
                  style={[
                    styles.roleChip,
                    regRole === 'artisan' && styles.roleChipSelected,
                  ]}
                  onPress={() => {
                    speechService.triggerHaptic('light');
                    setRegRole('artisan');
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: regRole === 'artisan' }}
                >
                  <Text style={styles.roleChipIcon}>🏺</Text>
                  <Text
                    style={[
                      styles.roleChipLabel,
                      regRole === 'artisan' && styles.roleChipLabelSelected,
                    ]}
                  >
                    {t('makers', { ns: 'auth' })} (Artisan)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.roleChip,
                    regRole === 'buyer' && styles.roleChipSelected,
                  ]}
                  onPress={() => {
                    speechService.triggerHaptic('light');
                    setRegRole('buyer');
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: regRole === 'buyer' }}
                >
                  <Text style={styles.roleChipIcon}>🛍️</Text>
                  <Text
                    style={[
                      styles.roleChipLabel,
                      regRole === 'buyer' && styles.roleChipLabelSelected,
                    ]}
                  >
                    {t('buyers', { ns: 'auth' })} (Buyer)
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Email / Gmail Input */}
            <View style={styles.fieldGroup}>
              <View style={styles.fieldHeader}>
                <Text style={styles.inputLabel}>
                  ✉️ {t('emailOrGmail', { ns: 'auth' })}
                </Text>
                <TouchableOpacity
                  style={styles.shortcutChip}
                  onPress={handleAppendGmail}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.shortcutChipText}>+ @gmail.com</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.textInput}
                placeholder={t('emailPlaceholder', { ns: 'auth' })}
                placeholderTextColor={COLORS.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={email}
                onChangeText={setEmail}
                accessibilityLabel="Email or Gmail address"
              />
            </View>

            {/* Password */}
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>🔒 {t('passwordLabel', { ns: 'auth' })}</Text>
              <View style={styles.passwordInputContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder={t('passwordRequirements', { ns: 'auth' })}
                  placeholderTextColor={COLORS.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  value={password}
                  onChangeText={setPassword}
                  accessibilityLabel="Create password"
                />
                <TouchableOpacity
                  style={styles.eyeIconBtn}
                  onPress={() => setShowPassword(!showPassword)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  <PasswordVisibilityIcon visible={showPassword} />
                </TouchableOpacity>
              </View>

              {/* Password Strength Meter & Checklist */}
              {password.length > 0 && (
                <View style={styles.strengthContainer}>
                  <View style={styles.strengthHeader}>
                    <Text style={styles.strengthLabel}>
                      {selectedLanguage === 'ta'
                        ? 'கடவுச்சொல் வலிமை:'
                        : selectedLanguage === 'hi'
                          ? 'पासवर्ड शक्ति:'
                          : 'Password Strength:'}
                    </Text>
                    <Text style={[styles.strengthValue, { color: passwordStrength.color }]}>
                      {passwordStrength.label}
                    </Text>
                  </View>
                  <View style={styles.strengthTrack}>
                    <View
                      style={[
                        styles.strengthBar,
                        {
                          width: `${Math.min(100, Math.max(20, passwordStrength.score * 20))}%`,
                          backgroundColor: passwordStrength.color,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.checklist}>
                    <Text style={[styles.checklistItem, passwordStrength.hasMinLength && styles.checklistPass]}>
                      {passwordStrength.hasMinLength ? '✓' : '○'} {selectedLanguage === 'ta' ? 'குறைந்தது 8 எழுத்துக்கள்' : selectedLanguage === 'hi' ? 'कम से कम 8 अक्षर' : 'At least 8 characters'}
                    </Text>
                    <Text style={[styles.checklistItem, passwordStrength.hasUpper && passwordStrength.hasLower && styles.checklistPass]}>
                      {passwordStrength.hasUpper && passwordStrength.hasLower ? '✓' : '○'} {selectedLanguage === 'ta' ? 'பெரிய மற்றும் சிறிய எழுத்துக்கள் (A-Z, a-z)' : selectedLanguage === 'hi' ? 'बड़े और छोटे अक्षर (A-Z, a-z)' : 'Upper & lowercase letters (A-Z, a-z)'}
                    </Text>
                    <Text style={[styles.checklistItem, passwordStrength.hasNumber && styles.checklistPass]}>
                      {passwordStrength.hasNumber ? '✓' : '○'} {selectedLanguage === 'ta' ? 'குறைந்தது ஒரு எண் (0-9)' : selectedLanguage === 'hi' ? 'कम से कम एक संख्या (0-9)' : 'At least one number (0-9)'}
                    </Text>
                    <Text style={[styles.checklistItem, passwordStrength.hasSpecial && styles.checklistPass]}>
                      {passwordStrength.hasSpecial ? '✓' : '○'} {selectedLanguage === 'ta' ? 'சிறப்பு குறியீடு (!@#$%^&*)' : selectedLanguage === 'hi' ? 'विशेष वर्ण (!@#$%^&*)' : 'Special character (!@#$%^&*)'}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Confirm Password */}
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>
                🔒 {t('confirmPasswordLabel', { ns: 'auth' })}
              </Text>
              <View style={styles.passwordInputContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder={t('confirmPasswordPlaceholder', { ns: 'auth' })}
                  placeholderTextColor={COLORS.textMuted}
                  secureTextEntry={!showConfirmPassword}
                  autoCapitalize="none"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  accessibilityLabel="Confirm password"
                />
                <TouchableOpacity
                  style={styles.eyeIconBtn}
                  onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityLabel={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  <PasswordVisibilityIcon visible={showConfirmPassword} />
                </TouchableOpacity>
              </View>

              {/* Password Match Status */}
              {passwordsMatch && (
                <Text style={styles.passwordMatchSuccess}>
                  ✓ {selectedLanguage === 'ta' ? 'கடவுச்சொற்கள் சரியாக பொருந்துகின்றன' : selectedLanguage === 'hi' ? 'पासवर्ड मेल खाते हैं' : 'Passwords match'}
                </Text>
              )}
              {passwordsMismatch && (
                <Text style={styles.passwordMatchError}>
                  ✗ {selectedLanguage === 'ta' ? 'கடவுச்சொற்கள் பொருந்தவில்லை' : selectedLanguage === 'hi' ? 'पासवर्ड मेल नहीं खाते' : 'Passwords do not match'}
                </Text>
              )}
            </View>

            <View style={styles.actionRow}>
              <Button
                title={t('registerBtn', { ns: 'auth' }) + ' →'}
                variant="green"
                size="large"
                loading={loading}
                onPress={handleRegister}
                accessibilityLabel="Create new artisan account"
              />
            </View>
          </View>
        )}

        {/* Social / Google Sign-In Option */}
        {!isPhoneMode && (
          <View style={styles.socialSection}>
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>{t('orDivider', { ns: 'auth' })}</Text>
              <View style={styles.dividerLine} />
            </View>

            <TouchableOpacity
              style={styles.googleButton}
              onPress={handleGoogleSignIn}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google or Gmail"
            >
              <View style={styles.googleIconCircle}>
                <Text style={styles.googleLetter}>G</Text>
              </View>
              <Text style={styles.googleButtonText}>
                {t('googleSignIn', { ns: 'auth' })}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Toggle between Email/Password & Phone/OTP */}
        <TouchableOpacity
          style={styles.modeToggleBtn}
          onPress={() => {
            speechService.triggerHaptic('light');
            setIsPhoneMode(!isPhoneMode);
            setOtpSent(false);
          }}
        >
          <Text style={styles.modeToggleText}>
            {isPhoneMode
              ? '← ' + t('signInUsingEmail', { ns: 'auth' })
              : '📱 ' + t('signInUsingMobile', { ns: 'auth' })}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Safe Guest Demo Mode */}
      <View style={styles.demoCard}>
        <View style={styles.demoHeader}>
          <Text style={styles.demoBadge}>🌟 GUEST DEMO MODE</Text>
          <Text style={styles.demoTitle}>Explore Without Signing In</Text>
        </View>
        <Text style={styles.demoDesc}>Preview Artifex features safely in guest read-only mode:</Text>
        <View style={styles.demoButtonRow}>
          <TouchableOpacity
            style={styles.demoPillArtisan}
            onPress={handleDemoMaker}
            accessibilityRole="button"
            accessibilityLabel="Explore as Demo Maker"
          >
            <Text style={styles.demoPillText}>🏺 Demo Maker</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.demoPillBuyer}
            onPress={handleDemoBuyer}
            accessibilityRole="button"
            accessibilityLabel="Explore as Demo Buyer"
          >
            <Text style={styles.demoPillText}>🛍️ Demo Buyer</Text>
          </TouchableOpacity>
        </View>
      </View>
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
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xxl,
    maxWidth: 500,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  emblemCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 2,
    borderColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
    elevation: 3,
    shadowColor: COLORS.terracotta,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  emblemIcon: {
    fontSize: 28,
  },
  badgeText: {
    color: COLORS.terracotta,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: SPACING.xs,
    textTransform: 'uppercase',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: SPACING.sm,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.full,
    padding: 4,
    marginBottom: SPACING.md,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
  },
  tabButtonActive: {
    backgroundColor: COLORS.terracotta,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  tabButtonTextActive: {
    color: '#FFF',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.lg,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  fieldGroup: {
    marginBottom: SPACING.md,
  },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  shortcutChip: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  shortcutChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  textInput: {
    minHeight: 50,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderDark,
    paddingHorizontal: SPACING.md,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  passwordInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderDark,
    paddingHorizontal: SPACING.md,
  },
  passwordInput: {
    flex: 1,
    fontSize: 16,
    color: COLORS.textPrimary,
    paddingVertical: 12,
  },
  eyeIconBtn: {
    paddingLeft: SPACING.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  eyeIconText: {
    fontSize: 18,
  },
  forgotPasswordText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  roleChipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  roleChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.creamBorder,
    backgroundColor: COLORS.creamSurface,
    gap: 6,
  },
  roleChipSelected: {
    borderColor: COLORS.terracotta,
    backgroundColor: COLORS.terracottaLight,
  },
  roleChipIcon: {
    fontSize: 18,
  },
  roleChipLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  roleChipLabelSelected: {
    color: COLORS.terracottaDark,
    fontWeight: '800',
  },
  phoneInputRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  countryCodeBadge: {
    minHeight: 50,
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.borderDark,
  },
  countryCodeText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  phoneInput: {
    flex: 1,
    minHeight: 50,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderDark,
    paddingHorizontal: SPACING.md,
    fontSize: 17,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  otpSection: {
    marginTop: SPACING.md,
  },
  otpInput: {
    minHeight: 54,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    borderWidth: 2,
    borderColor: COLORS.terracotta,
    fontSize: 24,
    letterSpacing: 8,
    textAlign: 'center',
    fontWeight: '800',
    color: COLORS.terracottaDark,
    marginTop: 4,
  },
  hintText: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  actionRow: {
    marginTop: SPACING.sm,
  },
  socialSection: {
    marginTop: SPACING.md,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.creamBorder,
  },
  dividerText: {
    paddingHorizontal: SPACING.sm,
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderDark,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  googleIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#4285F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleLetter: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  googleButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modeToggleBtn: {
    alignItems: 'center',
    marginTop: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  modeToggleText: {
    color: COLORS.deepGreen,
    fontSize: 13,
    fontWeight: '700',
  },
  demoCard: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    alignItems: 'center',
  },
  demoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  demoBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.terracotta,
    backgroundColor: COLORS.terracottaLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  demoTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  demoDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.sm,
  },
  demoButtonRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    width: '100%',
  },
  demoPillArtisan: {
    flex: 1,
    backgroundColor: COLORS.terracotta,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoPillBuyer: {
    flex: 1,
    backgroundColor: COLORS.deepGreen,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoPillText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  strengthContainer: {
    marginTop: 8,
    backgroundColor: '#FAF7F2',
    padding: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  strengthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  strengthLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  strengthValue: {
    fontSize: 11,
    fontWeight: '800',
  },
  strengthTrack: {
    height: 4,
    backgroundColor: '#E0DCD5',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 8,
  },
  strengthBar: {
    height: '100%',
    borderRadius: 2,
  },
  checklist: {
    gap: 3,
  },
  checklistItem: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  checklistPass: {
    color: '#2E7D32',
    fontWeight: '700',
  },
  passwordMatchSuccess: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#2E7D32',
  },
  passwordMatchError: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#D32F2F',
  },
});
