import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { COLORS } from '@/theme/colors';
import { getStoragePublicUrl, cleanStoragePath } from '@/services/storageImageResolver';

export interface UserAvatarProps {
  avatarUrl?: string | null;
  name?: string | null;
  role?: 'artisan' | 'buyer' | 'admin';
  size?: number;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  borderColor?: string;
  borderWidth?: number;
  showEditBadge?: boolean;
  onPress?: () => void;
  showOnlineDot?: boolean;
  isOnline?: boolean;
  accessibilityLabel?: string;
}

/**
 * STRICT SAFETY CHECK:
 * Guarantees that product photos, craft thumbnails, or product storage paths
 * are never mistakenly loaded as user avatars.
 */
function isDisallowedProductImage(url?: string | null): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('/products/') ||
    lower.includes('product-originals') ||
    lower.includes('product-enhanced') ||
    lower.includes('product-thumbs') ||
    lower.includes('product_images') ||
    lower.includes('thumb') ||
    lower.includes('/raw_') ||
    lower.includes('terracotta') ||
    lower.includes('pottery') ||
    lower.includes('saree') ||
    lower.includes('diya') ||
    lower.includes('woodcraft') ||
    lower.includes('brass') ||
    lower.includes('painting')
  );
}

/**
 * Resolves a storage path or full URL into a valid public avatar URL.
 */
function resolveAvatarUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Strict restriction: Reject product photos
  if (isDisallowedProductImage(trimmed)) {
    return null;
  }

  // Already a full web URL, local file, or blob/data URI
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  // Supabase Storage path in 'avatars' bucket
  const cleanPath = cleanStoragePath(trimmed, 'avatars');
  if (cleanPath) {
    const publicUrl = getStoragePublicUrl('avatars', cleanPath);
    if (publicUrl) return publicUrl;
  }

  return null;
}

export function UserAvatar({
  avatarUrl,
  name,
  role = 'artisan',
  size = 40,
  style,
  textStyle,
  borderColor,
  borderWidth,
  showEditBadge = false,
  onPress,
  showOnlineDot = false,
  isOnline = true,
  accessibilityLabel,
}: UserAvatarProps) {
  const [hasError, setHasError] = useState(false);

  const resolvedUrl = useMemo(() => {
    setHasError(false);
    return resolveAvatarUrl(avatarUrl);
  }, [avatarUrl]);

  // Artifex palette determination
  const backgroundColor = useMemo(() => {
    if (role === 'buyer') return COLORS.deepGreen; // #2D5A27
    if (role === 'admin') return COLORS.primary; // #1A2B4C
    return COLORS.terracotta; // #C85A32 (Artisan default)
  }, [role]);

  const defaultBorderColor = useMemo(() => {
    if (borderColor) return borderColor;
    if (role === 'buyer') return '#3E7B35';
    return '#E06B43';
  }, [borderColor, role]);

  // Initials extraction
  const monogram = useMemo(() => {
    if (!name) return '';
    const trimmed = name.trim();
    if (!trimmed) return '';
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return trimmed.substring(0, 1).toUpperCase();
  }, [name]);

  const fontSize = Math.max(10, Math.round(size * (monogram.length > 1 ? 0.36 : 0.44)));
  const effectiveBorderWidth = borderWidth !== undefined ? borderWidth : Math.max(1, Math.round(size * 0.04));

  const content = (
    <View
      style={[
        styles.avatarContainer,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor,
          borderColor: defaultBorderColor,
          borderWidth: effectiveBorderWidth,
        },
        style,
      ]}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel || `${name || role} avatar`}
    >
      {resolvedUrl && !hasError ? (
        <Image
          source={{ uri: resolvedUrl }}
          style={{
            width: size - effectiveBorderWidth * 2,
            height: size - effectiveBorderWidth * 2,
            borderRadius: (size - effectiveBorderWidth * 2) / 2,
          }}
          resizeMode="cover"
          onError={() => setHasError(true)}
        />
      ) : monogram ? (
        <Text
          style={[
            styles.monogramText,
            {
              fontSize,
              lineHeight: fontSize * 1.2,
            },
            textStyle,
          ]}
          numberOfLines={1}
        >
          {monogram}
        </Text>
      ) : (
        /* Clean Vector Silhouette fallback when no image and no name */
        <Svg
          width={Math.round(size * 0.55)}
          height={Math.round(size * 0.55)}
          viewBox="0 0 24 24"
          fill="none"
        >
          <Circle cx="12" cy="7" r="4" fill="#FFFFFF" fillOpacity={0.92} />
          <Path
            d="M4 20c0-4 4-6 8-6s8 2 8 6"
            stroke="#FFFFFF"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </Svg>
      )}

      {/* Camera / Edit Badge for Profile Screens */}
      {showEditBadge && (
        <View
          style={[
            styles.editBadge,
            {
              width: Math.max(22, Math.round(size * 0.32)),
              height: Math.max(22, Math.round(size * 0.32)),
              borderRadius: Math.max(11, Math.round(size * 0.16)),
              backgroundColor: role === 'buyer' ? COLORS.deepGreen : COLORS.terracottaDark,
              borderColor: COLORS.surface,
              borderWidth: 2,
            },
          ]}
        >
          <Text style={{ fontSize: Math.max(10, Math.round(size * 0.16)) }}>📷</Text>
        </View>
      )}

      {/* Live Online Indicator */}
      {showOnlineDot && (
        <View
          style={[
            styles.onlineDot,
            {
              width: Math.max(8, Math.round(size * 0.22)),
              height: Math.max(8, Math.round(size * 0.22)),
              borderRadius: Math.max(4, Math.round(size * 0.11)),
              backgroundColor: isOnline ? '#22C55E' : '#94A3B8',
              borderColor: COLORS.surface,
              borderWidth: 1.5,
            },
          ]}
        />
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || `Change photo for ${name || role}`}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  avatarContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    position: 'relative',
  },
  monogramText: {
    color: '#FFFFFF',
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  editBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  onlineDot: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
});
