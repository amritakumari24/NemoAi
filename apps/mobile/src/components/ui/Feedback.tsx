import { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  type DimensionValue,
} from 'react-native';
import { radii, spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';
import { SecondaryButton } from './Buttons';

interface LoadingSkeletonProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
}

export function LoadingSkeleton({
  width = '100%',
  height = 16,
  borderRadius = radii.sm,
}: LoadingSkeletonProps) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.42)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.85,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.42,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  return (
    <Animated.View
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
      pointerEvents="none"
      style={{
        width,
        height,
        borderRadius,
        backgroundColor: colors.subtle,
        opacity,
      }}
    />
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?(): void;
  retrying?: boolean;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.errorBox, { backgroundColor: colors.subtle }]}
    >
      <Text style={[styles.errorTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.errorMessage, { color: colors.secondaryText }]}>
        {message}
      </Text>
      {onRetry ? (
        <SecondaryButton
          label="Try again"
          loading={retrying}
          onPress={onRetry}
        />
      ) : null}
    </View>
  );
}

interface ProgressBarProps {
  value: number;
  label?: string;
}

export function ProgressBar({ value, label }: ProgressBarProps) {
  const { colors } = useTheme();
  if (!Number.isFinite(value)) {
    throw new RangeError('Progress value must be finite.');
  }
  const progress = Math.min(1, Math.max(0, value));
  const percentage = Math.round(progress * 100);
  return (
    <View style={styles.progressContainer}>
      {label ? (
        <Text style={[styles.progressLabel, { color: colors.secondaryText }]}>
          {label}
        </Text>
      ) : null}
      <View
        accessibilityLabel={label ?? 'Progress'}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percentage }}
        style={[styles.track, { backgroundColor: colors.subtle }]}
      >
        <View
          style={[
            styles.fill,
            { backgroundColor: colors.accent, width: `${percentage}%` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  errorBox: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  errorMessage: {
    fontSize: 13,
    lineHeight: 19,
  },
  progressContainer: {
    gap: spacing.sm,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  track: {
    height: 8,
    overflow: 'hidden',
    borderRadius: radii.pill,
  },
  fill: {
    height: '100%',
    borderRadius: radii.pill,
  },
});
