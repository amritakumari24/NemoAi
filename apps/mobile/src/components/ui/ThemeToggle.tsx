import { StyleSheet, Switch, Text, View } from 'react-native';
import { spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';

export function ThemeToggle() {
  const { colors, mode, toggleMode } = useTheme();
  const isDark = mode === 'dark';

  return (
    <View style={styles.row}>
      <View style={styles.copy}>
        <Text style={[styles.title, { color: colors.text }]}>Appearance</Text>
        <Text style={[styles.subtitle, { color: colors.secondaryText }]}>
          {isDark ? 'Dark theme' : 'Light theme'}
        </Text>
      </View>
      <Switch
        accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} theme`}
        onValueChange={toggleMode}
        thumbColor={isDark ? colors.primary : colors.card}
        trackColor={{ false: colors.border, true: colors.subtle }}
        value={isDark}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  copy: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
  },
  subtitle: {
    marginTop: spacing.xs,
    fontSize: 13,
  },
});
