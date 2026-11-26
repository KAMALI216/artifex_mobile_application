import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import Svg, {
  Path,
  Circle,
  G,
  Defs,
  LinearGradient,
  Stop,
  Rect,
} from 'react-native-svg';
import { COLORS } from '@/theme/colors';

export type LogoSize = 'sm' | 'md' | 'lg' | 'xl' | number;
export type LogoVariant = 'icon-only' | 'compact' | 'full';

export interface ArtifexLogoProps {
  size?: LogoSize;
  variant?: LogoVariant;
  showSubtitle?: boolean;
  subtitle?: string;
  lightMode?: boolean;
  style?: ViewStyle;
}

/**
 * Universal Artifex Logo Emblem
 * Incorporates traditional artisan kalash urn, pottery wheel spokes, and heritage craft motifs
 * adhering to the brand aesthetic: cream, terracotta, kundan gold, and deep forest green.
 */
export const ArtifexLogo: React.FC<ArtifexLogoProps> = ({
  size = 'md',
  variant = 'full',
  showSubtitle = true,
  subtitle = 'HERITAGE CRAFT COMMERCE',
  lightMode = false,
  style,
}) => {
  const pixelSize =
    typeof size === 'number'
      ? size
      : size === 'sm'
        ? 34
        : size === 'md'
          ? 56
          : size === 'lg'
            ? 88
            : 116;

  const textColor = lightMode ? '#FFFFFF' : COLORS.textPrimary || '#1C1917';
  const subtitleColor = lightMode ? '#FDFBF7' : COLORS.deepGreen;

  const renderIconSvg = () => (
    <Svg
      width={pixelSize}
      height={pixelSize}
      viewBox="0 0 100 100"
      fill="none"
    >
      <Defs>
        {/* Deep Maroon Circular Background Gradient */}
        <LinearGradient id="maroonBgGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#5B1414" />
          <Stop offset="45%" stopColor="#4A0E0E" />
          <Stop offset="100%" stopColor="#300707" />
        </LinearGradient>

        {/* Terracotta Kalash Gradient */}
        <LinearGradient id="terracottaGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#F97316" />
          <Stop offset="45%" stopColor="#E0572B" />
          <Stop offset="100%" stopColor="#B43403" />
        </LinearGradient>

        {/* Kundan Gold Ring Gradient */}
        <LinearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0%" stopColor="#FDE68A" />
          <Stop offset="50%" stopColor="#F59E0B" />
          <Stop offset="100%" stopColor="#D97706" />
        </LinearGradient>

        {/* Forest Green Trim Gradient */}
        <LinearGradient id="greenGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#34D399" />
          <Stop offset="100%" stopColor="#059669" />
        </LinearGradient>

        {/* Star Shimmer Gradient */}
        <LinearGradient id="starGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#FFFDF7" />
          <Stop offset="100%" stopColor="#FDE68A" />
        </LinearGradient>
      </Defs>

      {/* Deep Maroon Circular Background with Gold Rim */}
      <Circle
        cx="50"
        cy="50"
        r="47"
        fill="url(#maroonBgGrad)"
        stroke="url(#goldGrad)"
        strokeWidth="2.5"
      />

      {/* Inner Decorative Beaded / Dashed Cream & Gold Border */}
      <Circle
        cx="50"
        cy="50"
        r="41.5"
        fill="none"
        stroke="#FDF6E2"
        strokeWidth="1.2"
        strokeDasharray="3 2"
        opacity="0.85"
      />

      {/* Decorative Cardinal Craft Points */}
      <Circle cx="50" cy="8.5" r="1.8" fill="#FDE68A" />
      <Circle cx="91.5" cy="50" r="1.8" fill="#FDE68A" />
      <Circle cx="50" cy="91.5" r="1.8" fill="#FDE68A" />
      <Circle cx="8.5" cy="50" r="1.8" fill="#FDE68A" />

      {/* Small Decorative 4-Point Star in Upper-Right */}
      <Path
        d="M74 18 Q74 24 80 24 Q74 24 74 30 Q74 24 68 24 Q74 24 74 18 Z"
        fill="url(#starGrad)"
      />
      <Circle cx="74" cy="24" r="1.2" fill="#D97706" />

      {/* Secondary subtle star accent in upper-left */}
      <Path
        d="M26 27 Q26 30 29 30 Q26 30 26 33 Q26 30 23 30 Q26 30 26 27 Z"
        fill="#FDF6E2"
        opacity="0.55"
      />

      {/* Artisanal Kalash Terracotta Pot Symbol */}
      <G>
        {/* Traditional Mango Leaves / Craft Crown */}
        <Path
          d="M50 20 C46 25 43 29 45 34 C48 31 52 30 50 20 Z"
          fill="url(#greenGrad)"
        />
        <Path
          d="M50 20 C54 25 57 29 55 34 C52 31 48 30 50 20 Z"
          fill="url(#greenGrad)"
        />
        <Path
          d="M50 17 C48 22 47 26 50 31 C53 26 52 22 50 17 Z"
          fill="#6EE7B7"
        />

        {/* Golden Kalash Neck Rim */}
        <Rect
          x="42"
          y="33"
          width="16"
          height="4.5"
          rx="2"
          fill="url(#goldGrad)"
        />

        {/* Kalash Earthen Pot Body */}
        <Path
          d="M44 37.5 
             C36 43, 31 52, 33 63 
             C35 73, 42 77, 50 77 
             C58 77, 65 73, 67 63 
             C69 52, 64 43, 56 37.5 
             Z"
          fill="url(#terracottaGrad)"
        />

        {/* Handcrafted Pot Belly Traditional Band */}
        <Path
          d="M33.5 56 C39 60, 61 60, 66.5 56"
          stroke="url(#goldGrad)"
          strokeWidth="2.2"
          fill="none"
          strokeLinecap="round"
        />

        {/* Central Lotus Craft Wheel Motif on Pot */}
        <Circle cx="50" cy="62" r="4.5" fill="#FFFDF7" opacity="0.95" />
        <Circle cx="50" cy="62" r="2.5" fill="#B43403" />

        {/* Kalash Base Pedestal */}
        <Path
          d="M43 76.5 L57 76.5 L55 80 L45 80 Z"
          fill="url(#goldGrad)"
        />
      </G>
    </Svg>
  );

  if (variant === 'icon-only') {
    return <View style={[styles.container, style]}>{renderIconSvg()}</View>;
  }

  if (variant === 'compact') {
    return (
      <View style={[styles.compactContainer, style]}>
        {renderIconSvg()}
        <View style={styles.compactTextBox}>
          <Text style={[styles.compactTitle, { color: textColor }]}>
            ARTIFEX
          </Text>
          {showSubtitle && (
            <Text style={[styles.compactSubtitle, { color: subtitleColor }]}>
              {subtitle}
            </Text>
          )}
        </View>
      </View>
    );
  }

  // Full Variant
  const titleFontSize = Math.max(16, Math.round(pixelSize * 0.28));
  const subtitleFontSize = Math.max(9, Math.round(pixelSize * 0.12));

  return (
    <View style={[styles.fullContainer, style]}>
      {renderIconSvg()}
      <View style={styles.textStack}>
        <Text
          style={[
            styles.brandTitle,
            { color: textColor, fontSize: titleFontSize },
          ]}
        >
          ARTIFEX
        </Text>
        {showSubtitle && (
          <View style={styles.subtitlePill}>
            <Text
              style={[
                styles.subtitleText,
                { color: subtitleColor, fontSize: subtitleFontSize },
              ]}
            >
              {subtitle}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  compactTextBox: {
    justifyContent: 'center',
  },
  compactTitle: {
    fontFamily: 'serif',
    fontWeight: '800',
    fontSize: 20,
    letterSpacing: 2.5,
  },
  compactSubtitle: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginTop: 1,
  },
  fullContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  textStack: {
    alignItems: 'center',
    marginTop: 8,
  },
  brandTitle: {
    fontFamily: 'serif',
    fontWeight: '900',
    letterSpacing: 4.5,
    textAlign: 'center',
  },
  subtitlePill: {
    backgroundColor: '#FAF6EE',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5DAC8',
    marginTop: 4,
  },
  subtitleText: {
    fontWeight: '700',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
});
