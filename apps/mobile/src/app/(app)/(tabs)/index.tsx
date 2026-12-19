import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  healthResponseSchema,
  type DashboardMonth,
  type DashboardResponse,
} from '@nemo/shared';
import { NemoMascot } from '../../../components/mascot/NemoMascot';
import {
  AppCard,
  AppHeader,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  ProgressBar,
  SecondaryButton,
  SectionHeader,
  TransactionItem,
} from '../../../components/ui';
import { useAuth } from '../../../contexts/AuthContext';
import { useProfile } from '../../../contexts/ProfileContext';
import { useTheme } from '../../../theme/ThemeContext';
import { radii, spacing } from '../../../theme/tokens';
import {
  apiErrorMessage,
  fetchDashboard,
  fetchDashboardSummary,
  fetchNotificationPreferences,
} from '../../../services/api';
import {
  currentCalendarMonth,
  formatCalendarMonth,
  shiftCalendarMonth,
} from '../../../utils/calendar-month';
import {
  formatPaiseAmount,
  formatSignedPaiseAmount,
} from '../../../utils/financial-amount';
import {
  displayCalendarDate,
  transactionIsoToLocalDate,
} from '../../../utils/calendar-date';
import {
  notifyPreviousMonthSummary,
  shouldSendPreviousMonthSummary,
} from '../../../services/local-notifications';

type ConnectionStatus = 'checking' | 'connected' | 'disconnected';

const defaultApiUrl = Platform.select({
  android: 'http://10.0.2.2:4000/api',
  default: 'http://localhost:4000/api',
});
const apiUrl = process.env.EXPO_PUBLIC_API_URL || defaultApiUrl;

interface DashboardLoadError {
  key: string;
  message: string;
}

function dashboardInsightText(dashboard: DashboardResponse): string {
  const { summary, insight } = dashboard;
  switch (insight.kind) {
    case 'no_activity':
      return 'Add income and expense transactions to see a factual snapshot. Nemo will only summarize records you enter.';
    case 'expenses_exceed_income':
      return `Your recorded expenses exceed recorded income by ${formatPaiseAmount(Math.abs(summary.netCashFlowPaise))} this month. This reflects Nemo entries, not your complete finances.`;
    case 'income_without_expenses':
      return `You have recorded ${formatPaiseAmount(summary.incomePaise)} in income and no expenses for this month yet. Missing entries may change this picture.`;
    case 'largest_expense_category':
      return `Your largest recorded expense category this month is ${insight.largestCategoryName ?? 'not available'}. This is based on saved transactions.`;
    case 'balanced_cashflow':
      return 'Your recorded income and expenses balance for this month. This view includes only transactions saved in Nemo.';
  }
}

export default function HomeScreen() {
  const { profile, session } = useAuth();
  const { profile: financialProfile } = useProfile();
  const { colors, mode } = useTheme();
  const userId = session?.user.id ?? null;
  const accessToken = session?.access_token ?? null;
  const [month, setMonth] = useState<DashboardMonth>(currentCalendarMonth);
  const [dashboardRetry, setDashboardRetry] = useState(0);
  const currentMonth = currentCalendarMonth();
  const dashboardKey = `${userId ?? 'signed-out'}:${month}:${dashboardRetry}`;
  const [loadedDashboard, setLoadedDashboard] = useState<{
    key: string;
    data: DashboardResponse;
  } | null>(null);
  const [dashboardError, setDashboardError] =
    useState<DashboardLoadError | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const dashboard =
    loadedDashboard?.key === dashboardKey ? loadedDashboard.data : null;
  const visibleDashboardError =
    dashboardError?.key === dashboardKey ? dashboardError.message : null;
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('checking');
  const [connectionMessage, setConnectionMessage] = useState('Checking backend…');
  const monthlySummaryChecks = useRef(new Set<string>());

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

  useFocusEffect(
    useCallback(() => {
      const requestKey = dashboardKey;
      if (!accessToken) {
        setDashboardLoading(false);
        setDashboardError({
          key: requestKey,
          message: 'Sign in again to load your financial dashboard.',
        });
        return;
      }

      let active = true;
      setDashboardLoading(true);
      setDashboardError(null);
      void fetchDashboard(accessToken, month)
        .then((result) => {
          if (active) {
            setLoadedDashboard({ key: requestKey, data: result });
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setDashboardError({
              key: requestKey,
              message: apiErrorMessage(error),
            });
          }
        })
        .finally(() => {
          if (active) {
            setDashboardLoading(false);
          }
        });

      return () => {
        active = false;
      };
    }, [accessToken, dashboardKey, month]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!accessToken || !userId) {
        return;
      }
      const currentMonthValue = currentCalendarMonth();
      const checkKey = `${userId}:${currentMonthValue}`;
      if (monthlySummaryChecks.current.has(checkKey)) {
        return;
      }
      monthlySummaryChecks.current.add(checkKey);
      let active = true;
      void (async () => {
        const preferences = await fetchNotificationPreferences(accessToken);
        if (
          !preferences.localNotificationsEnabled ||
          !preferences.monthlySummary ||
          !(await shouldSendPreviousMonthSummary(userId, currentMonthValue))
        ) {
          return;
        }
        const previousMonth = shiftCalendarMonth(currentMonthValue, -1);
        const summary = await fetchDashboardSummary(accessToken, previousMonth);
        if (active) {
          await notifyPreviousMonthSummary(userId, summary);
        }
      })()
        .catch((error: unknown) => {
          console.warn('Monthly summary notification could not be prepared.', error);
        })
        .finally(() => {
          monthlySummaryChecks.current.delete(checkKey);
        });
      return () => {
        active = false;
      };
    }, [accessToken, userId]),
  );

  const summary = dashboard?.summary;
  const savedToGoalsPaise = dashboard
    ? dashboard.savingsGoals.reduce(
        (total, goal) => total + BigInt(goal.savedPaise),
        0n,
      )
    : 0n;
  const savedToGoalsAmount =
    savedToGoalsPaise <= BigInt(Number.MAX_SAFE_INTEGER)
      ? Number(savedToGoalsPaise)
      : null;
  const summaryCards = summary
    ? [
        {
          label: 'Monthly income',
          value: formatPaiseAmount(summary.incomePaise),
          note: 'Recorded income',
          valueColor: colors.accent,
        },
        {
          label: 'Monthly expenses',
          value: formatPaiseAmount(summary.expensesPaise),
          note: 'Recorded expenses',
          valueColor: colors.text,
        },
        {
          label: 'Net cash flow',
          value: formatSignedPaiseAmount(summary.netCashFlowPaise),
          note: 'Income minus expenses',
          valueColor:
            summary.netCashFlowPaise >= 0 ? colors.accent : colors.danger,
        },
        {
          label: 'Available balance',
          value: 'Unavailable',
          note: 'No verified account balance',
          valueColor: colors.secondaryText,
        },
        {
          label: 'Saved to goals',
          value:
            savedToGoalsAmount === null
              ? 'Unavailable'
              : formatPaiseAmount(savedToGoalsAmount),
          note: 'Recorded goal contributions, not a bank balance',
          valueColor:
            savedToGoalsAmount === null ? colors.secondaryText : colors.accent,
        },
      ]
    : [];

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
          title={`Welcome, ${financialProfile?.displayName ?? profile?.displayName ?? 'friend'}`}
          subtitle="Your financial picture, based only on what you have recorded."
        />

        <AppCard padding={spacing.lg}>
          <View style={styles.monthSelector}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => setMonth((current) => shiftCalendarMonth(current, -1))}
              style={[styles.monthButton, { backgroundColor: colors.subtle }]}
            >
              <Text style={[styles.monthArrow, { color: colors.text }]}>‹</Text>
            </Pressable>
            <View style={styles.monthTitleWrap}>
              <Text style={[styles.monthEyebrow, { color: colors.secondaryText }]}>
                MONTHLY OVERVIEW
              </Text>
              <Text style={[styles.monthTitle, { color: colors.text }]}>
                {formatCalendarMonth(month)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              accessibilityState={{ disabled: month >= currentMonth }}
              disabled={month >= currentMonth}
              onPress={() => setMonth((current) => shiftCalendarMonth(current, 1))}
              style={[
                styles.monthButton,
                {
                  backgroundColor: colors.subtle,
                  opacity: month >= currentMonth ? 0.4 : 1,
                },
              ]}
            >
              <Text style={[styles.monthArrow, { color: colors.text }]}>›</Text>
            </Pressable>
          </View>
        </AppCard>

        {dashboardLoading && !dashboard ? (
          <View style={styles.summaryGrid}>
            {[0, 1, 2, 3, 4].map((item) => (
              <AppCard key={item} padding={spacing.lg}>
                <View style={styles.skeletonCard}>
                  <LoadingSkeleton width="68%" height={14} />
                  <LoadingSkeleton width="82%" height={24} />
                  <LoadingSkeleton width="72%" height={12} />
                </View>
              </AppCard>
            ))}
          </View>
        ) : visibleDashboardError ? (
          <ErrorState
            title="Dashboard unavailable"
            message={visibleDashboardError}
            onRetry={() => setDashboardRetry((current) => current + 1)}
            retrying={dashboardLoading}
          />
        ) : dashboard && summary ? (
          <>
            <View style={styles.summaryGrid}>
              {summaryCards.map((card) => (
                <View key={card.label} style={styles.summaryTile}>
                  <AppCard padding={spacing.lg}>
                    <Text style={[styles.tileLabel, { color: colors.secondaryText }]}>
                      {card.label}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[styles.tileValue, { color: card.valueColor }]}
                    >
                      {card.value}
                    </Text>
                    <Text style={[styles.tileNote, { color: colors.secondaryText }]}>
                      {card.note}
                    </Text>
                  </AppCard>
                </View>
              ))}
            </View>

            <AppCard>
              <SectionHeader title="Safe-to-spend" />
              <Text style={[styles.unavailableValue, { color: colors.secondaryText }]}>
                Not available
              </Text>
              <Text style={[styles.bodyCopy, { color: colors.secondaryText }]}>
                {summary.safeToSpendReason}
              </Text>
            </AppCard>

            <AppCard>
              <SectionHeader title="Expense breakdown" />
              <Text style={[styles.sectionNote, { color: colors.secondaryText }]}>
                Actual recorded expenses · {formatCalendarMonth(month)}
              </Text>
              {dashboard.expenseBreakdown.length ? (
                <View style={styles.breakdownList}>
                  {dashboard.expenseBreakdown.map((category) => (
                    <View key={category.categoryId} style={styles.breakdownItem}>
                      <View style={styles.breakdownTitleRow}>
                        <Text
                          numberOfLines={1}
                          style={[styles.categoryName, { color: colors.text }]}
                        >
                          {category.categoryName}
                        </Text>
                        <Text style={[styles.categoryAmount, { color: colors.text }]}>
                          {formatPaiseAmount(category.amountPaise)}
                        </Text>
                      </View>
                      <ProgressBar
                        value={category.sharePercent / 100}
                        label={`${category.sharePercent}% of recorded expenses`}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <EmptyState
                  title="No expenses recorded"
                  description="Expense categories will appear here after you add transactions for this month."
                />
              )}
            </AppCard>

            <AppCard>
              <SectionHeader
                title="Budget progress"
                actionLabel="Manage"
                onAction={() => router.navigate('/(app)/(tabs)/budgets')}
              />
              <Text style={[styles.sectionNote, { color: colors.secondaryText }]}>
                Recorded spending compared with saved budget limits.
              </Text>
              {dashboard.budgetProgress.length ? (
                <View style={styles.breakdownList}>
                  {dashboard.budgetProgress.map((budget) => (
                    <View key={budget.id} style={styles.breakdownItem}>
                      <View style={styles.breakdownTitleRow}>
                        <Text
                          numberOfLines={1}
                          style={[styles.categoryName, { color: colors.text }]}
                        >
                          {budget.categoryName}
                        </Text>
                        <Text
                          style={[
                            styles.categoryAmount,
                            {
                              color: budget.isOverspent
                                ? colors.danger
                                : colors.text,
                            },
                          ]}
                        >
                          {Math.round(budget.progressPercent)}%
                        </Text>
                      </View>
                      <ProgressBar
                        value={budget.progressPercent / 100}
                        label={`${formatPaiseAmount(budget.spentPaise)} spent of ${formatPaiseAmount(budget.limitPaise)}`}
                      />
                      <Text
                        style={[
                          styles.sectionNote,
                          {
                            color: budget.isOverspent
                              ? colors.danger
                              : colors.secondaryText,
                          },
                        ]}
                      >
                        {budget.remainingPaise >= 0
                          ? `${formatPaiseAmount(budget.remainingPaise)} remaining`
                          : `${formatPaiseAmount(Math.abs(budget.remainingPaise))} over budget`}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <EmptyState
                  title="No budgets for this month"
                  description="Budget progress will appear here when budgets are available."
                />
              )}
              {dashboard.budgetProgress.some((budget) => budget.isOverspent) ? (
                <View style={styles.insightRow}>
                  <NemoMascot expression="concerned" size={54} />
                  <Text style={[styles.bodyCopy, { color: colors.secondaryText }]}>
                    Recorded spending is above one or more limits this month. You
                    can adjust a plan if it no longer fits; transactions not
                    entered in Nemo are not included.
                  </Text>
                </View>
              ) : null}
            </AppCard>

            <AppCard>
              <SectionHeader
                title="Savings goals"
                actionLabel="Manage"
                onAction={() => router.navigate('/(app)/(tabs)/budgets')}
              />
              {dashboard.savingsGoals.length ? (
                <View style={styles.breakdownList}>
                  {dashboard.savingsGoals.map((goal) => {
                    const targetDate = goal.targetDate
                      ? transactionIsoToLocalDate(goal.targetDate)
                      : null;
                    return (
                      <View key={goal.id} style={styles.goalRow}>
                        <View style={styles.goalCopy}>
                          <Text style={[styles.categoryName, { color: colors.text }]}>
                            {goal.name}
                          </Text>
                          <Text style={[styles.sectionNote, { color: colors.secondaryText }]}>
                            Target {formatPaiseAmount(goal.targetPaise)}
                            {targetDate
                              ? ` · by ${displayCalendarDate(targetDate)}`
                              : ''}
                          </Text>
                          <Text style={[styles.sectionNote, { color: colors.secondaryText }]}>
                            {formatPaiseAmount(goal.savedPaise)} saved · {goal.progressPercent}% of target · {goal.status}
                          </Text>
                          <ProgressBar value={goal.progressPercent / 100} />
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <EmptyState
                  title="No savings goals recorded"
                  description="Your goals will appear here when they are saved to your account."
                />
              )}
            </AppCard>

            <AppCard>
              <View style={styles.insightRow}>
                <NemoMascot expression="thinking" size={76} />
                <View style={styles.insightCopy}>
                  <Text style={[styles.insightTitle, { color: colors.text }]}>
                    Nemo’s insight
                  </Text>
                  <Text style={[styles.bodyCopy, { color: colors.secondaryText }]}>
                    {dashboardInsightText(dashboard)}
                  </Text>
                </View>
              </View>
              <View style={styles.insightAction}>
                <SecondaryButton
                  label="Meet Nemo"
                  onPress={() => router.navigate('/(app)/(tabs)/nemo-ai')}
                />
              </View>
            </AppCard>

            <AppCard>
              <SectionHeader
                title="Recent transactions"
                actionLabel="View all"
                onAction={() => router.navigate('/(app)/(tabs)/transactions')}
              />
              <Text style={[styles.sectionNote, { color: colors.secondaryText }]}>
                Latest saved transactions across all dates.
              </Text>
              {dashboard.recentTransactions.length ? (
                <View style={styles.recentList}>
                  {dashboard.recentTransactions.map((transaction) => {
                    const date = transactionIsoToLocalDate(
                      transaction.transactionDate,
                    );
                    return (
                      <View key={transaction.id} style={styles.recentItem}>
                        <TransactionItem
                          title={transaction.description || transaction.categoryName}
                          subtitle={[
                            transaction.categoryName,
                            date ? displayCalendarDate(date) : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          kind={transaction.kind}
                          amountLabel={`${transaction.kind === 'income' ? '+' : '−'}${formatPaiseAmount(transaction.amountPaise)}`}
                        />
                      </View>
                    );
                  })}
                </View>
              ) : (
                <EmptyState
                  title="No transactions yet"
                  description="Your saved income and expenses will appear here."
                  action={
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        router.navigate('/(app)/(tabs)/transactions')
                      }
                      style={[
                        styles.linkButton,
                        { backgroundColor: colors.subtle },
                      ]}
                    >
                      <Text style={[styles.linkButtonText, { color: colors.primary }]}>
                        Add a transaction
                      </Text>
                    </Pressable>
                  }
                />
              )}
            </AppCard>

            <Text style={[styles.disclaimer, { color: colors.secondaryText }]}>
              Figures reflect saved transaction records for the selected month. They are not a bank balance or a complete financial statement.
            </Text>
          </>
        ) : null}

        <AppCard>
          <View style={styles.connectionHeader}>
            <Text style={[styles.connectionTitle, { color: colors.text }]}>
              Backend connection
            </Text>
            {connectionStatus === 'checking' ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : (
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      connectionStatus === 'connected'
                        ? colors.accent
                        : colors.danger,
                  },
                ]}
              />
            )}
          </View>
          <Text style={[styles.connectionMessage, { color: colors.secondaryText }]}>
            {connectionMessage}
          </Text>
          {connectionStatus === 'disconnected' ? (
            <View style={styles.retryConnection}>
              <ErrorState
                message={connectionMessage}
                onRetry={() => void checkConnection()}
              />
            </View>
          ) : null}
        </AppCard>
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
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  monthButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  monthArrow: {
    marginTop: -4,
    fontSize: 30,
    lineHeight: 34,
  },
  monthTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  monthEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  monthTitle: {
    marginTop: spacing.xs,
    fontSize: 18,
    fontWeight: '700',
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  summaryTile: {
    width: '48%',
  },
  skeletonCard: {
    gap: spacing.md,
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  tileValue: {
    marginTop: spacing.md,
    fontSize: 21,
    fontWeight: '800',
  },
  tileNote: {
    marginTop: spacing.xs,
    fontSize: 11,
  },
  unavailableValue: {
    marginTop: spacing.md,
    fontSize: 18,
    fontWeight: '700',
  },
  bodyCopy: {
    marginTop: spacing.sm,
    fontSize: 13,
    lineHeight: 20,
  },
  sectionNote: {
    marginTop: spacing.sm,
    fontSize: 12,
    lineHeight: 18,
  },
  breakdownList: {
    gap: spacing.lg,
    marginTop: spacing.lg,
  },
  breakdownItem: {
    gap: spacing.sm,
  },
  breakdownTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  categoryName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  categoryAmount: {
    fontSize: 13,
    fontWeight: '700',
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  goalCopy: {
    flex: 1,
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  insightCopy: {
    flex: 1,
  },
  insightTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  insightAction: {
    maxWidth: 180,
    marginTop: spacing.md,
  },
  recentList: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  recentItem: {
    minHeight: 58,
  },
  disclaimer: {
    paddingHorizontal: spacing.xs,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  linkButton: {
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
  },
  linkButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  connectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  connectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  connectionMessage: {
    marginTop: spacing.sm,
    fontSize: 12,
    lineHeight: 18,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  retryConnection: {
    marginTop: spacing.md,
  },
});
