import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radii, spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';

const tabs = [
  { id: 'index', label: 'Home', glyph: '⌂', href: '/(app)/(tabs)' },
  {
    id: 'transactions',
    label: 'Transactions',
    glyph: '↕',
    href: '/(app)/(tabs)/transactions',
  },
  { id: 'budgets', label: 'Budgets', glyph: '◷', href: '/(app)/(tabs)/budgets' },
  { id: 'nemo-ai', label: 'Nemo AI', glyph: '✦', href: '/(app)/(tabs)/nemo-ai' },
  { id: 'profile', label: 'Profile', glyph: '◎', href: '/(app)/(tabs)/profile' },
] as const;

export function BottomNavigation() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const currentRoute = segments.at(-1);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          paddingBottom: Math.max(insets.bottom, spacing.sm),
        },
      ]}
    >
      {tabs.map((tab) => {
        const selected =
          tab.id === 'index'
            ? !currentRoute ||
              currentRoute === '(app)' ||
              currentRoute === '(tabs)'
            : currentRoute === tab.id;
        return (
          <Pressable
            accessibilityLabel={tab.label}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            key={tab.id}
            onPress={() => router.navigate(tab.href)}
            style={styles.tab}
          >
            <View
              style={[
                styles.iconWrap,
                selected && { backgroundColor: colors.subtle },
              ]}
            >
              <Text
                style={[
                  styles.glyph,
                  { color: selected ? colors.primary : colors.secondaryText },
                ]}
              >
                {tab.glyph}
              </Text>
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { color: selected ? colors.primary : colors.secondaryText },
                selected && styles.selectedLabel,
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    minWidth: 58,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: spacing.xs,
  },
  iconWrap: {
    minWidth: 42,
    minHeight: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  glyph: {
    fontSize: 21,
    lineHeight: 24,
  },
  label: {
    fontSize: 10,
    fontWeight: '500',
  },
  selectedLabel: {
    fontWeight: '700',
  },
});
