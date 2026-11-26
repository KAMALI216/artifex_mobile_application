import React from 'react';
import { Tabs } from 'expo-router';
import { Platform, Text } from 'react-native';
import { COLORS } from '@/theme/colors';
import { useTranslation } from 'react-i18next';
import { HeaderActions } from '@/components/HeaderActions';
import { ArtifexLogo } from '@/components/ArtifexLogo';

export default function BuyerTabLayout() {
  const { t } = useTranslation(['buyer', 'common']);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: COLORS.deepGreen,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 88 : 68,
          paddingBottom: Platform.OS === 'ios' ? 24 : 10,
          paddingTop: 8,
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.08,
          shadowRadius: 4,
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
        headerRight: () => <HeaderActions role="buyer" />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabDiscover', { ns: 'buyer' }),
          tabBarLabel: t('tabDiscover', { ns: 'buyer' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>🔍</Text>
          ),
          headerTitle: () => <ArtifexLogo size="sm" variant="compact" />,
        }}
      />

      <Tabs.Screen
        name="rfqs"
        options={{
          title: t('tabRfqs', { ns: 'buyer' }),
          tabBarLabel: t('tabRfqs', { ns: 'buyer' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>📋</Text>
          ),
          headerTitle: t('tabRfqs', { ns: 'buyer' }),
        }}
      />

      <Tabs.Screen
        name="messages"
        options={{
          title: t('tabMessages', { ns: 'buyer' }),
          tabBarLabel: t('tabMessages', { ns: 'buyer' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>💬</Text>
          ),
          headerTitle: t('tabMessages', { ns: 'buyer' }),
        }}
      />

      <Tabs.Screen
        name="orders"
        options={{
          title: t('tabOrders', { ns: 'buyer' }),
          tabBarLabel: t('tabOrders', { ns: 'buyer' }),
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 24 : 20 }}>📦</Text>
          ),
          headerTitle: t('tabOrders', { ns: 'buyer' }),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          href: null,
          title: t('tabProfile', { ns: 'buyer' }),
          headerTitle: t('tabProfile', { ns: 'buyer' }),
        }}
      />
    </Tabs>
  );
}
