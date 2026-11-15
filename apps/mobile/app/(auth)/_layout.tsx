import React from 'react';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';

export default function AuthLayout() {
  const { t } = useTranslation(['auth', 'consent', 'common']);

  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.surface,
        },
        headerTintColor: COLORS.textPrimary,
        headerTitleStyle: {
          fontWeight: '700',
        },
        contentStyle: {
          backgroundColor: COLORS.background,
        },
      }}
    >
      <Stack.Screen name="language" options={{ headerShown: false }} />
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="role" options={{ title: t('selectRole', { ns: 'auth' }) }} />
      <Stack.Screen name="login" options={{ title: t('enterPhone', { ns: 'auth' }) }} />
      <Stack.Screen name="consent" options={{ title: t('consentTitle', { ns: 'consent' }) }} />
      <Stack.Screen name="onboarding" options={{ title: t('onboardingTitle', { ns: 'auth' }) }} />
    </Stack>
  );
}
