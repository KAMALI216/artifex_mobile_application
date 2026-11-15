import React, { useState } from 'react';
import {
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';

export interface ImageCompareProps {
  originalUri: string;
  enhancedUri: string;
  ssim?: number;
  deltaE?: number;
  style?: ViewStyle;
}

export const ImageCompare: React.FC<ImageCompareProps> = ({
  originalUri,
  enhancedUri,
  ssim = 0.942,
  deltaE = 2.8,
  style,
}) => {
  const [sliderPos, setSliderPos] = useState(0.5); // 0.0 to 1.0 (50% split)
  const [containerWidth, setContainerWidth] = useState(300);

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_, gestureState) => {
      if (containerWidth > 0) {
        const newPos = Math.max(0.05, Math.min(0.95, gestureState.moveX / containerWidth));
        setSliderPos(newPos);
      }
    },
  });

  return (
    <View
      style={[styles.container, style]}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {/* Enhanced Image (Underneath) */}
      <Image source={{ uri: enhancedUri }} style={styles.image} resizeMode="cover" />

      {/* Original Image (Clipped Overlay) */}
      <View
        style={[
          styles.clippedContainer,
          { width: `${sliderPos * 100}%` },
        ]}
      >
        <Image
          source={{ uri: originalUri }}
          style={[styles.image, { width: containerWidth }]}
          resizeMode="cover"
        />
      </View>

      {/* Slider Line & Handle */}
      <View
        {...panResponder.panHandlers}
        style={[styles.sliderLine, { left: `${sliderPos * 100}%` }]}
      >
        <View style={styles.handle}>
          <Text style={styles.handleArrow}>◀ ▶</Text>
        </View>
      </View>

      {/* Labels */}
      <View style={styles.tagLeft}>
        <Text style={styles.tagText}>Original</Text>
      </View>
      <View style={styles.tagRight}>
        <Text style={[styles.tagText, { color: COLORS.aiTealLight }]}>AI Enhanced ✨</Text>
      </View>

      {/* Metrics Badge */}
      <View style={styles.metricsBadge}>
        <Text style={styles.metricsText}>
          Fidelity SSIM: {ssim.toFixed(3)} | Color ΔE: {deltaE.toFixed(1)}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 280,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: '#000',
    position: 'relative',
    marginVertical: SPACING.md,
  },
  image: {
    ...StyleSheet.absoluteFillObject,
    height: 280,
  },
  clippedContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  sliderLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  handle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
  },
  handleArrow: {
    fontSize: 10,
    fontWeight: 'bold',
    color: COLORS.textPrimary,
  },
  tagLeft: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tagRight: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(13,148,136,0.85)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tagText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
  metricsBadge: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  metricsText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '500',
  },
});
