import React from 'react';
import { Tabs, router } from 'expo-router';
import { View, Text, StyleSheet, Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { COLORS } from '@/theme/colors';
import { useTranslation } from 'react-i18next';
import { HeaderActions } from '@/components/HeaderActions';
import { ArtifexLogo } from '@/components/ArtifexLogo';

function PackagePlusTabIcon({ color, focused }: { color: string; focused: boolean }) {
  return (
    <Svg
      width={focused ? 24 : 22}
      height={focused ? 24 : 22}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={focused ? 2.4 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M16.5 9.4 7.55 4.24a1.78 1.78 0 0 0-2.5 1.55v12.42a1.78 1.78 0 0 0 2.5 1.55L16.5 14.6" />
      <Path d="M21 16v6" />
      <Path d="M18 19h6" />
      <Path d="m3.29 7 10.42 6" />
      <Path d="M12 22V12" />
    </Svg>
  );
}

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
        headerRight: () => <HeaderActions role="artisan" />,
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
          headerTitle: () => <ArtifexLogo size="sm" variant="compact" />,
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
          title: t('addNew', { ns: 'artisan', defaultValue: 'Add New' }),
          tabBarLabel: t('addNew', { ns: 'artisan', defaultValue: 'Add New' }),
          tabBarIcon: ({ color, focused }) => (
            <PackagePlusTabIcon color={color} focused={focused} />
          ),
          headerTitle: t('tabAdd', { ns: 'artisan', defaultValue: 'Add Product' }),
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
        name="messages"
        options={{
          title: t('tabMessages', { ns: 'artisan', defaultValue: 'Messages' }),
          tabBarLabel: t('tabMessages', { ns: 'artisan', defaultValue: 'Messages' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>💬</Text>
          ),
          headerTitle: t('tabMessages', { ns: 'artisan', defaultValue: 'Messages' }),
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

      <Tabs.Screen
        name="product-details"
        options={{
          href: null,
          headerShown: false,
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          href: null,
          title: t('tabProfile', { ns: 'artisan', defaultValue: 'Profile' }),
          headerTitle: t('tabProfile', { ns: 'artisan', defaultValue: 'Artisan Profile' }),
        }}
      />

      <Tabs.Screen
        name="ask-artifex"
        options={{
          href: null,
          title: 'Ask Artifex',
          headerTitle: 'Ask Artifex Assistant',
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerProfileBtn: {
    marginRight: 16,
    padding: 6,
    borderRadius: 20,
    backgroundColor: COLORS.creamMuted,
  },
});
