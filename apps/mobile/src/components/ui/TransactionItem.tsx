import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radii, spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';

export interface TransactionItemProps {
  title: string;
  subtitle: string;
  amountLabel: string;
  kind: 'income' | 'expense';
  leadingAdornment?: ReactNode;
}

export function TransactionItem({
  title,
  subtitle,
  amountLabel,
  kind,
  leadingAdornment,
}: TransactionItemProps) {
  const { colors } = useTheme();
  const amountColor = kind === 'income' ? colors.accent : colors.text;

  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: colors.subtle }]}>
        {leadingAdornment ?? (
          <Text style={[styles.iconFallback, { color: colors.primary }]}>•</Text>
        )}
      </View>
      <View style={styles.description}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
          {title}
        </Text>
        <Text numberOfLines={1} style={[styles.subtitle, { color: colors.secondaryText }]}>
          {subtitle}
        </Text>
      </View>
      <Text style={[styles.amount, { color: amountColor }]}>{amountLabel}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  icon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  iconFallback: {
    fontSize: 27,
    lineHeight: 30,
  },
  description: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
  },
  subtitle: {
    marginTop: spacing.xs,
    fontSize: 12,
  },
  amount: {
    maxWidth: '40%',
    fontSize: 14,
    fontWeight: '700',
  },
});
