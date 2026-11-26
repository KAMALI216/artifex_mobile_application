import '@/services/polyfills';
import React, { useEffect } from 'react';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import '@/i18n';
import { COLORS } from '@/theme/colors';
import { NetInfoBanner } from '@/components/NetInfoBanner';
import { useNetworkStore } from '@/stores/networkStore';
import { useAuthStore } from '@/stores/authStore';
import { useOutboxStore } from '@/services/outbox';
import { observabilityService } from '@/services/observability';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 1000 * 60 * 5,
    },
  },
});

export default function RootLayout() {
  const initializeNetworkListener = useNetworkStore((state) => state.initializeNetworkListener);
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const loadPersistedQueue = useOutboxStore((state) => state.loadPersistedQueue);
  const pathname = usePathname();

  // Automatic screen tracking
  useEffect(() => {
    if (pathname) {
      observabilityService.trackScreen(pathname);
    }
  }, [pathname]);

  useEffect(() => {
    // 1. Initialize Network connectivity listener
    const unsubscribeNet = initializeNetworkListener();

    // 2. Initialize Safe Observability (Sentry / PostHog without crashing if keys empty)
    observabilityService.init();

    // 3. Initialize secure Supabase session
    initializeAuth();

    // 4. Load persisted outbox drafts/edits
    loadPersistedQueue();

    return () => {
      unsubscribeNet();
    };
  }, [initializeNetworkListener, initializeAuth, loadPersistedQueue]);

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" backgroundColor={COLORS.surface} />
      <View style={styles.container}>
        <NetInfoBanner />
        <Stack
          screenOptions={{
            headerStyle: {
              backgroundColor: COLORS.surface,
            },
            headerTintColor: COLORS.textPrimary,
            headerTitleStyle: {
              fontWeight: 'bold',
            },
            contentStyle: {
              backgroundColor: COLORS.background,
            },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(artisan)" options={{ headerShown: false }} />
          <Stack.Screen name="(buyer)" options={{ headerShown: false }} />
          <Stack.Screen name="(admin)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="notifications" options={{ headerShown: false }} />
        </Stack>
      </View>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
});
