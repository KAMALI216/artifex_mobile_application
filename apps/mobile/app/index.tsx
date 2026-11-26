import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
  StatusBar,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { router, useRootNavigationState } from 'expo-router';
import { useAuthStore } from '@/stores/authStore';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';
import { ArtifexLogo } from '@/components/ArtifexLogo';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function ArtifexSplashScreen() {
  const navigationState = useRootNavigationState();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const role = useAuthStore((state) => state.role);
  const isLoading = useAuthStore((state) => state.isLoading);
  const profile = useAuthStore((state) => state.profile);

  const hasRedirected = useRef(false);
  const [minSplashElapsed, setMinSplashElapsed] = useState(false);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.92)).current;
  const contentSlideAnim = useRef(new Animated.Value(18)).current;
  const contentFadeAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  const navigateNext = () => {
    if (hasRedirected.current) return;
    hasRedirected.current = true;
    speechService.triggerHaptic('light');

    const auth = useAuthStore.getState();
    if (auth.isAuthenticated && auth.profile?.onboarding_done) {
      if (auth.profile.role === 'buyer') {
        router.replace('/(buyer)');
      } else {
        router.replace('/(artisan)');
      }
      return;
    }

    if (auth.isAuthenticated && !auth.profile?.onboarding_done) {
      router.replace('/(auth)/onboarding');
      return;
    }

    // Expected launch flow for first-time / non-authenticated users
    router.replace('/(auth)/language');
  };

  useEffect(() => {
    // 1. Fast, smooth entrance animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 60,
        useNativeDriver: true,
      }),
    ]).start();

    // 2. Snappy content entrance for tagline & description
    Animated.parallel([
      Animated.timing(contentFadeAnim, {
        toValue: 1,
        duration: 450,
        delay: 150,
        useNativeDriver: true,
      }),
      Animated.timing(contentSlideAnim, {
        toValue: 0,
        duration: 450,
        delay: 150,
        useNativeDriver: true,
      }),
    ]).start();

    // 3. Progress bar fill over splash duration (1.0s)
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 1000,
      useNativeDriver: false,
    }).start();

    const minTimer = setTimeout(() => {
      setMinSplashElapsed(true);
    }, 950);

    return () => clearTimeout(minTimer);
  }, []);

  // Smoothly trigger navigation when navigation is ready, splash min time has elapsed, and auth state is loaded
  useEffect(() => {
    if (minSplashElapsed && navigationState?.key && !isLoading && !hasRedirected.current) {
      navigateNext();
    }
  }, [minSplashElapsed, navigationState?.key, isLoading]);

  // When navigator is ready or user taps to skip early
  const handleScreenPress = () => {
    if (navigationState?.key && !isLoading) {
      navigateNext();
    }
  };

  const progressBarWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <TouchableOpacity
      activeOpacity={1}
      style={styles.container}
      onPress={handleScreenPress}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#FAF6EE" />

      {/* Decorative Top Craft Arch Pattern */}
      <View style={styles.topPatternContainer}>
        <View style={styles.decorativeArch}>
          <Text style={styles.decorativeArchText}>❖  •  ✦  •  ❖  •  ✦  •  ❖</Text>
        </View>
      </View>

      {/* Main Central Brand Area */}
      <View style={styles.centerContainer}>
        {/* Universal Artifex Logo */}
        <Animated.View
          style={[
            styles.emblemWrapper,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <ArtifexLogo size="lg" variant="full" />
        </Animated.View>

        {/* Tagline & One-Line Description */}
        <Animated.View
          style={[
            styles.textGroup,
            {
              opacity: contentFadeAnim,
              transform: [{ translateY: contentSlideAnim }],
            },
          ]}
        >
          {/* Tagline: Artisan • Craft • Market */}
          <View style={styles.taglinePill}>
            <Text style={styles.taglineText}>Artisan • Craft • Market</Text>
          </View>

          {/* Description */}
          <Text style={styles.description}>
            Empowering artisans to showcase their crafts and connect with the right market.
          </Text>

          {/* Loading Indicator when initializing profile/session */}
          {isLoading && (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={COLORS.terracotta || '#C2410C'} />
              <Text style={styles.loadingText}>Connecting to craft guild...</Text>
            </View>
          )}
        </Animated.View>

        {/* Subtle Artisan-Inspired Craft Visuals Strip */}
        <Animated.View
          style={[
            styles.craftVisualsStrip,
            { opacity: contentFadeAnim },
          ]}
        >
          <View style={styles.craftBadge}>
            <Text style={styles.craftIcon}>🏺</Text>
            <Text style={styles.craftLabel}>Pottery</Text>
          </View>

          <View style={styles.craftBadge}>
            <Text style={styles.craftIcon}>🗿</Text>
            <Text style={styles.craftLabel}>Sculpture</Text>
          </View>

          <View style={styles.craftBadge}>
            <Text style={styles.craftIcon}>🧵</Text>
            <Text style={styles.craftLabel}>Handloom</Text>
          </View>

          <View style={styles.craftBadge}>
            <Text style={styles.craftIcon}>🪔</Text>
            <Text style={styles.craftLabel}>Metalcraft</Text>
          </View>
        </Animated.View>
      </View>

      {/* Bottom Loading Progress & Tap Prompt */}
      <View style={styles.bottomContainer}>
        <View style={styles.progressBarTrack}>
          <Animated.View
            style={[
              styles.progressBarFill,
              { width: progressBarWidth },
            ]}
          />
        </View>

        <Text style={styles.tapPrompt}>Tap anywhere to continue →</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF6EE', // Elegant soft artisan cream
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: Platform.OS === 'ios' ? 54 : 36,
    paddingBottom: Platform.OS === 'ios' ? 44 : 28,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as any } : {}),
  },

  topPatternContainer: {
    width: '100%',
    alignItems: 'center',
    paddingTop: SPACING.xs,
  },

  decorativeArch: {
    paddingVertical: 6,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(107, 29, 47, 0.05)',
  },

  decorativeArchText: {
    color: '#6B1D2F', // Rich royal maroon
    fontSize: 12,
    letterSpacing: 3,
    fontWeight: '700',
  },

  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    maxWidth: 380,
  },

  emblemWrapper: {
    marginBottom: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  outerRing: {
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: '#FFEDD5', // Soft terracotta light
    borderWidth: 2.5,
    borderColor: '#C2410C', // Warm terracotta
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#6B1D2F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },

  middleRing: {
    width: 126,
    height: 126,
    borderRadius: 63,
    borderWidth: 1.5,
    borderColor: '#D97706', // Kundan gold
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },

  innerCore: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: '#6B1D2F', // Deep royal maroon
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },

  emblemIcon: {
    fontSize: 54,
  },

  sparkleBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#C2410C',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FAF6EE',
  },

  sparkleText: {
    fontSize: 12,
  },

  brandTextGroup: {
    alignItems: 'center',
    marginBottom: SPACING.md,
  },

  guildBadge: {
    backgroundColor: 'rgba(194, 65, 12, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(194, 65, 12, 0.25)',
    marginBottom: 6,
  },

  guildBadgeText: {
    color: '#C2410C', // Terracotta
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },

  brandTitle: {
    fontSize: 40,
    fontWeight: '900',
    color: '#6B1D2F', // Royal maroon
    letterSpacing: 4,
    textAlign: 'center',
    textShadowColor: 'rgba(107, 29, 47, 0.15)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },

  textGroup: {
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: SPACING.sm,
  },

  taglinePill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: '#FFF',
    borderWidth: 1.5,
    borderColor: '#C2410C',
    marginBottom: SPACING.md,
    elevation: 2,
    shadowColor: '#C2410C',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },

  taglineText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#C2410C', // Terracotta
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },

  description: {
    fontSize: 14,
    fontWeight: '500',
    color: '#44403C', // Warm dark stone
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 320,
    marginBottom: SPACING.lg,
  },

  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: SPACING.md,
    backgroundColor: '#FAF6EE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },

  loadingText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#C2410C',
  },

  craftVisualsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    width: '100%',
    paddingHorizontal: SPACING.xs,
  },

  craftBadge: {
    flex: 1,
    maxWidth: 78,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E7DFC6', // Cream border
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },

  craftIcon: {
    fontSize: 22,
    marginBottom: 2,
  },

  craftLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6B1D2F', // Maroon
  },

  bottomContainer: {
    width: '100%',
    alignItems: 'center',
    paddingBottom: SPACING.xs,
  },

  progressBarTrack: {
    width: Math.min(SCREEN_WIDTH * 0.6, 220),
    height: 4,
    backgroundColor: 'rgba(107, 29, 47, 0.12)',
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    marginBottom: SPACING.sm,
  },

  progressBarFill: {
    height: '100%',
    backgroundColor: '#C2410C', // Terracotta fill
    borderRadius: RADIUS.full,
  },

  tapPrompt: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8B2C42', // Soft maroon
    letterSpacing: 0.5,
  },
});
