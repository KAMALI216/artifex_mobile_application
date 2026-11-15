/**
 * Virtualized & Accessible Craft Catalog List Component.
 * File: apps/mobile/src/components/VirtualCraftList.tsx
 *
 * Implements Phase 11 Performance & Accessibility specifications:
 * 1. FlatList virtualization with fixed item heights (getItemLayout)
 * 2. React.memo card component to eliminate redundant re-renders
 * 3. Support for 200% dynamic font scaling (maxFontSizeMultiplier=2.0)
 * 4. Android TalkBack & iOS VoiceOver screen-reader compliance
 * 5. Okabe-Ito color-blind safe status and action indicators
 */

import React, { useCallback, useMemo } from 'react';
import {
  FlatList,
  Image,
  ListRenderItemInfo,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export interface CraftItem {
  id: string;
  title: string;
  category: string;
  priceInr: number;
  imageUrl?: string;
  artisanName: string;
  state: string;
  giCertified?: boolean;
  stockQty: number;
}

export interface VirtualCraftListProps {
  items: CraftItem[];
  onItemPress?: (item: CraftItem) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  onEndReached?: () => void;
  emptyMessage?: string;
  testID?: string;
}

const ITEM_HEIGHT = 120;
const ITEM_MARGIN = 10;
const TOTAL_ROW_HEIGHT = ITEM_HEIGHT + ITEM_MARGIN;

// Color-blind safe palette (Okabe-Ito & Slate)
const PALETTE = {
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  accentAmber: '#D97706',
  accentBlue: '#0284C7',
  successGreen: '#059669',
  border: '#E2E8F0',
};

/**
 * Individual memoized craft item to prevent unnecessary DOM / Virtual tree re-renders.
 */
const CraftCardItem = React.memo(
  ({
    item,
    onPress,
  }: {
    item: CraftItem;
    onPress?: (item: CraftItem) => void;
  }) => {
    const handlePress = useCallback(() => {
      if (onPress) {
        onPress(item);
      }
    }, [item, onPress]);

    const formattedPrice = useMemo(() => {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(item.priceInr);
    }, [item.priceInr]);

    const accessibilityLabel = `${item.title}, ${item.category} by ${item.artisanName} from ${item.state}. Price: ${formattedPrice}. ${
      item.giCertified ? 'GI Certified heritage craft.' : ''
    } ${item.stockQty > 0 ? `${item.stockQty} in stock.` : 'Made to order.'}`;

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={handlePress}
        activeOpacity={0.7}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint="Double tap to open product details, pricing breakdown, and artisan heritage story"
        testID={`craft-card-${item.id}`}
      >
        {item.imageUrl ? (
          <Image
            source={{ uri: item.imageUrl }}
            style={styles.thumbnail}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={[styles.thumbnail, styles.thumbnailPlaceholder]}>
            <Text style={styles.thumbnailText} maxFontSizeMultiplier={1.5}>
              🎨
            </Text>
          </View>
        )}

        <View style={styles.detailsContainer}>
          <View style={styles.headerRow}>
            <Text
              style={styles.title}
              numberOfLines={1}
              allowFontScaling={true}
              maxFontSizeMultiplier={2.0}
            >
              {item.title}
            </Text>
            {item.giCertified && (
              <View
                style={styles.giBadge}
                accessible={true}
                accessibilityLabel="Geographical Indication Certified"
              >
                <Text style={styles.giText} maxFontSizeMultiplier={1.5}>
                  GI
                </Text>
              </View>
            )}
          </View>

          <Text
            style={styles.subtitle}
            numberOfLines={1}
            allowFontScaling={true}
            maxFontSizeMultiplier={2.0}
          >
            {item.category} • {item.state}
          </Text>

          <Text
            style={styles.artisan}
            numberOfLines={1}
            allowFontScaling={true}
            maxFontSizeMultiplier={2.0}
          >
            By {item.artisanName}
          </Text>

          <View style={styles.footerRow}>
            <Text
              style={styles.price}
              allowFontScaling={true}
              maxFontSizeMultiplier={2.0}
            >
              {formattedPrice}
            </Text>
            <Text
              style={[
                styles.stock,
                { color: item.stockQty > 0 ? PALETTE.successGreen : PALETTE.accentAmber },
              ]}
              allowFontScaling={true}
              maxFontSizeMultiplier={2.0}
            >
              {item.stockQty > 0 ? `In Stock (${item.stockQty})` : 'Made to Order'}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }
);

CraftCardItem.displayName = 'CraftCardItem';

/**
 * Virtualized list optimized for fast 60fps scrolling and instant cold start.
 */
export const VirtualCraftList: React.FC<VirtualCraftListProps> = ({
  items,
  onItemPress,
  onRefresh,
  refreshing = false,
  onEndReached,
  emptyMessage = 'No crafts found in this catalog view.',
  testID = 'virtual-craft-list',
}) => {
  // Constant item layout avoids runtime height measurements and layout thrashing
  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: TOTAL_ROW_HEIGHT,
      offset: TOTAL_ROW_HEIGHT * index,
      index,
    }),
    []
  );

  const keyExtractor = useCallback((item: CraftItem) => item.id, []);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<CraftItem>) => (
      <CraftCardItem item={item} onPress={onItemPress} />
    ),
    [onItemPress]
  );

  const renderEmpty = useCallback(
    () => (
      <View style={styles.emptyContainer}>
        <Text
          style={styles.emptyText}
          allowFontScaling={true}
          maxFontSizeMultiplier={2.0}
        >
          {emptyMessage}
        </Text>
      </View>
    ),
    [emptyMessage]
  );

  return (
    <FlatList
      data={items}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      getItemLayout={getItemLayout}
      initialNumToRender={6}
      maxToRenderPerBatch={8}
      windowSize={5}
      removeClippedSubviews={Platform.OS !== 'web'}
      onRefresh={onRefresh}
      refreshing={refreshing}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={renderEmpty}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      testID={testID}
      accessibilityRole="list"
    />
  );
};

const styles = StyleSheet.create({
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  card: {
    flexDirection: 'row',
    height: ITEM_HEIGHT,
    marginBottom: ITEM_MARGIN,
    backgroundColor: PALETTE.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  thumbnail: {
    width: 90,
    height: 90,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  thumbnailPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbnailText: {
    fontSize: 32,
  },
  detailsContainer: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'space-between',
    height: 90,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: PALETTE.textPrimary,
    flex: 1,
    marginRight: 6,
  },
  giBadge: {
    backgroundColor: PALETTE.accentAmber,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  giText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    color: PALETTE.textSecondary,
    marginTop: 2,
  },
  artisan: {
    fontSize: 12,
    color: PALETTE.accentBlue,
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  price: {
    fontSize: 16,
    fontWeight: '800',
    color: PALETTE.textPrimary,
  },
  stock: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: PALETTE.textSecondary,
    textAlign: 'center',
  },
});

