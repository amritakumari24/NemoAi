import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../../theme/ThemeContext';

export function AuthLoadingScreen() {
  const { colors, mode } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.mark, { backgroundColor: colors.primary }]}>
        <Text style={[styles.markText, { color: colors.onPrimary }]}>N</Text>
      </View>
      <ActivityIndicator color={colors.primary} size="small" style={styles.spinner} />
      <Text style={[styles.message, { color: colors.secondaryText }]}>
        Checking your secure session…
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
  },
  markText: {
    fontSize: 32,
    fontWeight: '800',
  },
  spinner: {
    marginTop: 28,
  },
  message: {
    marginTop: 12,
    fontSize: 14,
  },
});
