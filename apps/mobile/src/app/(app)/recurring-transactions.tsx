import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import type { RecurringTransactionsResponse } from '@nemo/shared';
import { NemoMascot } from '../../components/mascot/NemoMascot';
import {
  AppCard,
  AppHeader,
  AppScreen,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  SecondaryButton,
} from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme/ThemeContext';
import { spacing } from '../../theme/tokens';
import {
  apiErrorMessage,
  fetchRecurringTransactions,
} from '../../services/api';
import { formatPaiseAmount } from '../../utils/financial-amount';
import { transactionIsoToLocalDate } from '../../utils/calendar-date';

function displayDate(value: string): string {
  const date = transactionIsoToLocalDate(value);
  return date
    ? new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(date)
    : value;
}

export default function RecurringTransactionsScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const accessToken = session?.access_token ?? null;
  const userId = session?.user.id ?? null;
  const [loaded, setLoaded] = useState<{
    userId: string;
    result: RecurringTransactionsResponse;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const visibleResult =
    loaded && loaded.userId === userId ? loaded.result : null;
  const loadRequest = useRef(0);

  const loadCandidates = useCallback(async () => {
    const requestId = ++loadRequest.current;
    if (!accessToken || !userId) {
      setError('Sign in again to review recurring patterns.');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchRecurringTransactions(accessToken);
      if (requestId === loadRequest.current) {
        setLoaded({ userId, result });
      }
    } catch (cause) {
      if (requestId === loadRequest.current) {
        setError(apiErrorMessage(cause));
      }
    } finally {
      if (requestId === loadRequest.current) {
        setIsLoading(false);
      }
    }
  }, [accessToken, userId]);

  useFocusEffect(
    useCallback(() => {
      void loadCandidates();
      return () => {
        loadRequest.current += 1;
      };
    }, [loadCandidates]),
  );

  return (
    <AppScreen>
      <AppHeader
        eyebrow="SPENDING PATTERNS"
        title="Possible recurring expenses"
        subtitle="Patterns found in up to 12 months of saved expenses."
        showBack
      />
      {error ? (
        <ErrorState
          title="Patterns unavailable"
          message={error}
          onRetry={() => void loadCandidates()}
          retrying={isLoading}
        />
      ) : isLoading && !visibleResult ? (
        <AppCard>
          <View style={styles.skeletons}>
            <LoadingSkeleton height={86} />
            <LoadingSkeleton height={86} />
          </View>
        </AppCard>
      ) : visibleResult?.candidates.length ? (
        <>
          {visibleResult.candidates.map((candidate) => (
            <AppCard key={`${candidate.categoryId}:${candidate.description}`}>
              <View style={styles.cardHeader}>
                <NemoMascot expression="thinking" size={46} />
                <View style={styles.cardCopy}>
                  <Text style={[styles.name, { color: colors.text }]}>
                    {candidate.description}
                  </Text>
                  <Text style={[styles.secondary, { color: colors.secondaryText }]}>
                    {candidate.categoryName} · possible {candidate.frequency} pattern
                  </Text>
                </View>
                <Text style={[styles.amount, { color: colors.text }]}>
                  {formatPaiseAmount(candidate.typicalAmountPaise)}
                </Text>
              </View>
              <Text style={[styles.secondary, { color: colors.secondaryText }]}>
                {candidate.occurrenceCount} observations, averaging{' '}
                {Math.round(candidate.averageIntervalDays)} days apart.
              </Text>
              <Text style={[styles.secondary, { color: colors.secondaryText }]}>
                Observed from {displayDate(candidate.firstObservedAt)} to{' '}
                {displayDate(candidate.lastObservedAt)}.
              </Text>
            </AppCard>
          ))}
          <AppCard>
            <Text style={[styles.disclaimer, { color: colors.secondaryText }]}>
              {visibleResult.disclaimer}
            </Text>
          </AppCard>
          <SecondaryButton
            label="Open purchase simulator"
            onPress={() =>
              router.push(
                '/(app)/purchase-simulator' as import('expo-router').Href,
              )
            }
          />
        </>
      ) : (
        <AppCard layout="centered">
          <EmptyState
            title="No clear pattern yet"
            description={
              visibleResult?.disclaimer ??
              'Nemo needs at least three consistently spaced expenses with a matching description before suggesting a pattern.'
            }
            illustration={<NemoMascot expression="thinking" size={88} />}
          />
        </AppCard>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  skeletons: {
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
  },
  secondary: {
    fontSize: 12,
    lineHeight: 18,
  },
  amount: {
    fontSize: 15,
    fontWeight: '800',
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
  },
});
