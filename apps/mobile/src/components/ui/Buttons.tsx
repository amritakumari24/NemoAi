import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { radii, spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';

interface ButtonProps {
  label: string;
  onPress(): void;
  disabled?: boolean;
  loading?: boolean;
  leadingAdornment?: ReactNode;
  trailingAdornment?: ReactNode;
}

interface StyledButtonProps extends ButtonProps {
  variant: 'primary' | 'secondary';
}

function StyledButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  leadingAdornment,
  trailingAdornment,
  variant,
}: StyledButtonProps) {
  const { colors } = useTheme();
  const unavailable = disabled || loading;
  const isPrimary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: unavailable, busy: loading }}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: isPrimary ? colors.primary : colors.card,
          borderColor: isPrimary ? colors.primary : colors.border,
        },
        !isPrimary && styles.secondary,
        unavailable && styles.disabled,
        pressed && !unavailable && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? colors.onPrimary : colors.primary} />
      ) : (
        <View style={styles.content}>
          {leadingAdornment}
          <Text
            style={[
              styles.label,
              { color: isPrimary ? colors.onPrimary : colors.text },
            ]}
          >
            {label}
          </Text>
          {trailingAdornment}
        </View>
      )}
    </Pressable>
  );
}

export function PrimaryButton(props: ButtonProps) {
  return <StyledButton {...props} variant="primary" />;
}

export function SecondaryButton(props: ButtonProps) {
  return <StyledButton {...props} variant="secondary" />;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  secondary: {
    borderWidth: 1,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.58,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
});
