import React from 'react';
import { Tabs } from 'expo-router';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { COLORS } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

export default function ArtisanTabLayout() {
  const { t } = useTranslation(['artisan', 'common']);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: COLORS.terracotta,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 88 : 70,
          paddingBottom: Platform.OS === 'ios' ? 24 : 10,
          paddingTop: 8,
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.08,
          shadowRadius: 4,
        },
        tabBarItemStyle: {
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        headerStyle: {
          backgroundColor: COLORS.surface,
          borderBottomColor: COLORS.border,
          borderBottomWidth: 1,
        },
        headerTintColor: COLORS.textPrimary,
        headerTitleStyle: {
          fontWeight: '800',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabHome', { ns: 'artisan' }),
          tabBarLabel: t('tabHome', { ns: 'artisan' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>🏠</Text>
          ),
          headerTitle: t('title', { ns: 'artisan' }),
        }}
      />

      <Tabs.Screen
        name="products"
        options={{
          title: t('tabProducts', { ns: 'artisan' }),
          tabBarLabel: t('tabProducts', { ns: 'artisan' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>🏺</Text>
          ),
          headerTitle: t('tabProducts', { ns: 'artisan' }),
        }}
      />

      <Tabs.Screen
        name="add-product"
        options={{
          title: t('tabAdd', { ns: 'artisan' }),
          tabBarLabel: '',
          tabBarStyle: { display: 'none' },
          tabBarIcon: () => (
            <View style={styles.fabContainer}>
              <View style={styles.fabCircle}>
                <Text style={styles.fabPlus}>➕</Text>
              </View>
              <Text style={styles.fabLabel}>{t('addNew', { ns: 'artisan' })}</Text>
            </View>
          ),
          headerTitle: t('tabAdd', { ns: 'artisan' }),
        }}
      />

      <Tabs.Screen
        name="orders"
        options={{
          title: t('tabOrders', { ns: 'artisan' }),
          tabBarLabel: t('tabOrders', { ns: 'artisan' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>📦</Text>
          ),
          headerTitle: t('tabOrders', { ns: 'artisan' }),
        }}
      />

      <Tabs.Screen
        name="insights"
        options={{
          title: t('tabInsights', { ns: 'artisan' }),
          tabBarLabel: t('tabInsights', { ns: 'artisan' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>📊</Text>
          ),
          headerTitle: t('tabInsights', { ns: 'artisan' }),
        }}
      />

      <Tabs.Screen
        name="image-studio"
        options={{
          href: null,
          headerTitle: 'AI Image Studio',
        }}
      />

      <Tabs.Screen
        name="opportunities"
        options={{
          href: null,
          headerTitle: 'Opportunities',
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  fabContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    top: -12,
  },
  fabCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: COLORS.surface,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  fabPlus: {
    fontSize: 22,
    color: COLORS.textInverse,
  },
  fabLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.terracottaDark,
    marginTop: 2,
  },
});
