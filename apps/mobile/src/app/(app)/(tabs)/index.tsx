import { useCallback, useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { healthResponseSchema } from '@nemo/shared';
import { NemoMascot } from '../../../components/mascot/NemoMascot';
import {
  AppCard,
  AppHeader,
  ErrorState,
  LoadingSkeleton,
  PrimaryButton,
  SectionHeader,
} from '../../../components/ui';
import { useAuth } from '../../../contexts/AuthContext';
import { useTheme } from '../../../theme/ThemeContext';
import { spacing } from '../../../theme/tokens';

type ConnectionStatus = 'checking' | 'connected' | 'disconnected';

const defaultApiUrl = Platform.select({
  android: 'http://10.0.2.2:4000/api',
  default: 'http://localhost:4000/api',
});
const apiUrl = process.env.EXPO_PUBLIC_API_URL || defaultApiUrl;

export default function HomeScreen() {
  const { profile } = useAuth();
  const { colors, mode } = useTheme();
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('checking');
  const [connectionMessage, setConnectionMessage] = useState('Checking backend…');

  const checkConnection = useCallback(async () => {
    setConnectionStatus('checking');
    setConnectionMessage('Checking backend…');

    try {
      const response = await fetch(`${apiUrl}/health`);
      if (!response.ok) {
        throw new Error(`Backend returned HTTP ${response.status}.`);
      }

      const result = healthResponseSchema.safeParse(await response.json());
      if (!result.success) {
        throw new Error('Backend returned an unexpected health response.');
      }

      setConnectionStatus('connected');
      setConnectionMessage(`Connected to ${result.data.service}.`);
    } catch (error) {
      setConnectionStatus('disconnected');
      setConnectionMessage(
        error instanceof Error ? error.message : 'Unable to reach the backend.',
      );
    }
  }, []);

  useEffect(() => {
    void checkConnection();
  }, [checkConnection]);

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppHeader
          eyebrow="NEMO AI"
          title={`Welcome, ${profile?.displayName ?? 'friend'}`}
          subtitle="A thoughtful companion for your financial journey."
        />

        <AppCard layout="hero">
          <View style={styles.heroCopy}>
            <Text style={[styles.heroEyebrow, { color: colors.accent }]}>
              YOUR MONEY, MADE CLEARER
            </Text>
            <Text style={[styles.heroTitle, { color: colors.text }]}>
              A calmer way to feel in control.
            </Text>
            <Text style={[styles.heroDescription, { color: colors.secondaryText }]}>
              Start with a clear view of your finances. Your personal overview
              will take shape as you add information.
            </Text>
            <View style={styles.heroButton}>
              <PrimaryButton
                label="Meet Nemo"
                onPress={() => router.navigate('/(app)/(tabs)/nemo-ai')}
              />
            </View>
          </View>
          <NemoMascot expression="happy" size={92} />
        </AppCard>

        <AppCard>
          <SectionHeader title="Backend connection" />
          {connectionStatus === 'checking' ? (
            <View style={styles.skeletonBlock}>
              <LoadingSkeleton width={148} height={16} />
              <LoadingSkeleton width="84%" height={14} />
            </View>
          ) : connectionStatus === 'disconnected' ? (
            <View style={styles.connectionError}>
              <ErrorState
                message={connectionMessage}
                onRetry={() => void checkConnection()}
              />
            </View>
          ) : (
            <View
              accessibilityLiveRegion="polite"
              style={styles.connectionRow}
            >
              <View style={[styles.statusDot, { backgroundColor: colors.accent }]} />
              <View style={styles.connectionCopy}>
                <Text style={[styles.connectionTitle, { color: colors.text }]}>
                  Backend connected
                </Text>
                <Text style={[styles.connectionMessage, { color: colors.secondaryText }]}>
                  {connectionMessage}
                </Text>
              </View>
            </View>
          )}
        </AppCard>
        <View style={styles.bottomSpace} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
  },
  heroCopy: {
    flex: 1,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  heroTitle: {
    marginTop: spacing.sm,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 28,
  },
  heroDescription: {
    marginTop: spacing.sm,
    fontSize: 13,
    lineHeight: 19,
  },
  heroButton: {
    maxWidth: 190,
    marginTop: spacing.md,
  },
  skeletonBlock: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  connectionError: {
    marginTop: spacing.md,
  },
  connectionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  statusDot: {
    width: 10,
    height: 10,
    marginTop: 4,
    borderRadius: 5,
  },
  connectionCopy: {
    flex: 1,
  },
  connectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  connectionMessage: {
    marginTop: spacing.xs,
    fontSize: 13,
    lineHeight: 19,
  },
  bottomSpace: {
    height: spacing.sm,
  },
});
