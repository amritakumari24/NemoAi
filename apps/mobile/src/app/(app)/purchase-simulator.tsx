import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type {
  CategoryResponse,
  PurchaseSimulationResponse,
  SavingsGoalResponse,
} from '@nemo/shared';
import { NemoMascot } from '../../components/mascot/NemoMascot';
import {
  AppCard,
  AppHeader,
  AppScreen,
  AmountInput,
  ErrorState,
  LoadingSkeleton,
  PrimaryButton,
  SecondaryButton,
} from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme/ThemeContext';
import { radii, spacing } from '../../theme/tokens';
import { triggerSelectionHaptic } from '../../utils/haptic-feedback';
import {
  apiErrorMessage,
  fetchCategories,
  fetchSavingsGoals,
  simulatePurchase,
} from '../../services/api';
import { currentCalendarMonth } from '../../utils/calendar-month';
import {
  formatPaiseAmount,
  formatSignedPaiseAmount,
  rupeesToPaise,
} from '../../utils/financial-amount';
import type { PurchaseSimulationRequest } from '@nemo/shared';

function ChoiceChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress(): void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      style={[
        styles.choice,
        {
          backgroundColor: selected ? colors.primary : colors.card,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={{ color: selected ? colors.onPrimary : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function PurchaseSimulatorScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const accessToken = session?.access_token ?? null;
  const userId = session?.user.id ?? null;
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [goals, setGoals] = useState<SavingsGoalResponse[]>([]);
  const [dataError, setDataError] = useState<string | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [fundsEstimate, setFundsEstimate] = useState('');
  const [plannedContribution, setPlannedContribution] = useState('');
  const [loadedResult, setLoadedResult] = useState<{
    userId: string;
    value: PurchaseSimulationResponse;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const loadRequest = useRef(0);
  const result = loadedResult?.userId === userId ? loadedResult.value : null;

  const loadData = useCallback(async () => {
    const requestId = ++loadRequest.current;
    if (!accessToken || !userId) {
      setDataError('Sign in again to run a purchase simulation.');
      setIsLoadingData(false);
      return;
    }
    setIsLoadingData(true);
    setDataError(null);
    try {
      const [loadedCategories, loadedGoals] = await Promise.all([
        fetchCategories(accessToken, 'expense'),
        fetchSavingsGoals(accessToken),
      ]);
      if (requestId === loadRequest.current) {
        setCategories(loadedCategories);
        setGoals(loadedGoals.goals);
      }
    } catch (error) {
      if (requestId === loadRequest.current) {
        setDataError(apiErrorMessage(error));
      }
    } finally {
      if (requestId === loadRequest.current) {
        setIsLoadingData(false);
      }
    }
  }, [accessToken, userId]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      return () => {
        loadRequest.current += 1;
      };
    }, [loadData]),
  );

  const submitSimulation = async () => {
    if (!accessToken || !userId) {
      setFormError('Sign in again to run this simulation.');
      return;
    }
    let amountPaise: number;
    let availableFundsEstimatePaise: number | undefined;
    let plannedGoalContributionPaise: number;
    try {
      amountPaise = rupeesToPaise(amount) ?? 0;
      availableFundsEstimatePaise =
        fundsEstimate.trim() === ''
          ? undefined
          : rupeesToPaise(fundsEstimate);
      plannedGoalContributionPaise =
        plannedContribution.trim() === ''
          ? 0
          : (rupeesToPaise(plannedContribution) ?? 0);
    } catch (error) {
      setFormError(apiErrorMessage(error));
      return;
    }
    if (amountPaise < 1) {
      setFormError('Enter a purchase amount greater than ₹0.00.');
      return;
    }
    if (plannedGoalContributionPaise > 0 && !goalId) {
      setFormError('Choose a savings goal for the planned contribution.');
      return;
    }

    const request: PurchaseSimulationRequest = {
      amountPaise,
      month: currentCalendarMonth(),
      ...(categoryId ? { categoryId } : {}),
      ...(goalId ? { goalId } : {}),
      ...(availableFundsEstimatePaise !== undefined
        ? { availableFundsEstimatePaise }
        : {}),
      plannedGoalContributionPaise,
    };
    setIsSimulating(true);
    setFormError(null);
    try {
      setLoadedResult({
        userId,
        value: await simulatePurchase(accessToken, request),
      });
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader
        eyebrow="SCENARIO TOOL"
        title="What if I buy it?"
        subtitle="Explore a purchase against your recorded activity. No financial records are changed."
        showBack
      />

      <AppCard layout="hero">
        <View style={styles.heroRow}>
          <NemoMascot
            expression={
              result?.availableFundsEstimate &&
              result.availableFundsEstimate.afterPurchaseAndContributionPaise < 0
                ? 'concerned'
                : 'thinking'
            }
            size={76}
          />
          <Text style={[styles.helper, { color: colors.secondaryText }]}>
            Nemo can compare this scenario with saved expenses and budgets, but
            cannot verify money in your bank account.
          </Text>
        </View>
      </AppCard>

      {dataError ? (
        <ErrorState
          title="Scenario data unavailable"
          message={dataError}
          onRetry={() => void loadData()}
          retrying={isLoadingData}
        />
      ) : isLoadingData ? (
        <AppCard>
          <View style={styles.skeletons}>
            <LoadingSkeleton height={48} />
            <LoadingSkeleton height={48} />
            <LoadingSkeleton height={48} />
          </View>
        </AppCard>
      ) : (
        <>
          <AppCard>
            <AmountInput
              label="Proposed purchase"
              value={amount}
              onChangeText={(value) => {
                setAmount(value);
                setLoadedResult(null);
              }}
              placeholder="0.00"
              helperText="Enter rupees with up to two decimal places."
            />
            <Text style={[styles.fieldLabel, { color: colors.text }]}>
              Expense category (optional)
            </Text>
            <View style={styles.choices}>
              <ChoiceChip
                label="No category"
                selected={!categoryId}
                onPress={() => setCategoryId(null)}
              />
              {categories.map((category) => (
                <ChoiceChip
                  key={category.id}
                  label={category.name}
                  selected={categoryId === category.id}
                  onPress={() => setCategoryId(category.id)}
                />
              ))}
            </View>
            <AmountInput
              label="Your funds estimate (optional)"
              value={fundsEstimate}
              onChangeText={(value) => {
                setFundsEstimate(value);
                setLoadedResult(null);
              }}
              placeholder="Leave blank if unknown"
              helperText="Only your own estimate; Nemo does not verify it with a bank."
            />
            <Text style={[styles.fieldLabel, { color: colors.text }]}>
              Savings goal impact (optional)
            </Text>
            <View style={styles.choices}>
              <ChoiceChip
                label="No goal"
                selected={!goalId}
                onPress={() => {
                  setGoalId(null);
                  setPlannedContribution('');
                }}
              />
              {goals.map((goal) => (
                <ChoiceChip
                  key={goal.id}
                  label={goal.name}
                  selected={goalId === goal.id}
                  onPress={() => setGoalId(goal.id)}
                />
              ))}
            </View>
            {goalId ? (
              <AmountInput
                label="Hypothetical contribution"
                value={plannedContribution}
                onChangeText={(value) => {
                  setPlannedContribution(value);
                  setLoadedResult(null);
                }}
                placeholder="0.00"
                helperText="This is only a scenario; it will not be added to your goal."
              />
            ) : null}
            {formError ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.error, { color: colors.danger }]}
              >
                {formError}
              </Text>
            ) : null}
            <PrimaryButton
              label="Run simulation"
              loading={isSimulating}
              disabled={isLoadingData}
              onPress={() => void submitSimulation()}
            />
          </AppCard>

          {result ? (
            <AppCard>
              <Text style={[styles.resultTitle, { color: colors.text }]}>
                Scenario estimate · {result.month}
              </Text>
              <View style={styles.resultRow}>
                <Text style={[styles.helper, { color: colors.secondaryText }]}>
                  Recorded net cash flow
                </Text>
                <Text style={[styles.resultValue, { color: colors.text }]}>
                  {formatSignedPaiseAmount(result.recordedNetCashFlowPaise)}
                </Text>
              </View>
              <View style={styles.resultRow}>
                <Text style={[styles.helper, { color: colors.secondaryText }]}>
                  After proposed purchase
                </Text>
                <Text style={[styles.resultValue, { color: colors.text }]}>
                  {formatSignedPaiseAmount(
                    result.projectedRecordedNetCashFlowPaise,
                  )}
                </Text>
              </View>
              {result.availableFundsEstimate ? (
                <View style={styles.resultRow}>
                  <Text style={[styles.helper, { color: colors.secondaryText }]}>
                    Your unverified estimate after purchase and contribution
                  </Text>
                  <Text style={[styles.resultValue, { color: colors.text }]}>
                    {formatSignedPaiseAmount(
                      result.availableFundsEstimate
                        .afterPurchaseAndContributionPaise,
                    )}
                  </Text>
                </View>
              ) : null}
              {result.budgetImpact ? (
                <View style={styles.impactBox}>
                  <Text style={[styles.impactTitle, { color: colors.text }]}>
                    {result.budgetImpact.categoryName} budget
                  </Text>
                  <Text style={[styles.helper, { color: colors.secondaryText }]}>
                    Remaining before: {formatSignedPaiseAmount(
                      result.budgetImpact.remainingBeforePurchasePaise,
                    )}
                  </Text>
                  <Text style={[styles.helper, { color: colors.secondaryText }]}>
                    Remaining after: {formatSignedPaiseAmount(
                      result.budgetImpact.remainingAfterPurchasePaise,
                    )}
                  </Text>
                  <Text style={[styles.helper, { color: colors.secondaryText }]}>
                    Recorded spending {formatPaiseAmount(
                      result.budgetImpact.spentPaise,
                    )} of {formatPaiseAmount(result.budgetImpact.limitPaise)}.
                  </Text>
                </View>
              ) : categoryId ? (
                <Text style={[styles.helper, { color: colors.secondaryText }]}>
                  No budget is set for the selected category this month.
                </Text>
              ) : null}
              {result.goalImpact ? (
                <View style={styles.impactBox}>
                  <Text style={[styles.impactTitle, { color: colors.text }]}>
                    {result.goalImpact.goalName}
                  </Text>
                  <Text style={[styles.helper, { color: colors.secondaryText }]}>
                    Remaining to target: {formatPaiseAmount(
                      result.goalImpact.remainingToTargetBeforePaise,
                    )} before, {formatPaiseAmount(
                      result.goalImpact.remainingToTargetAfterPaise,
                    )} after the hypothetical contribution.
                  </Text>
                  <Text style={[styles.helper, { color: colors.secondaryText }]}>
                    Your recorded goal progress is unchanged.
                  </Text>
                </View>
              ) : null}
              {result.assumptions.map((assumption) => (
                <Text
                  key={assumption}
                  style={[styles.assumption, { color: colors.secondaryText }]}
                >
                  {assumption}
                </Text>
              ))}
              <SecondaryButton
                label="Adjust this scenario"
                onPress={() => setLoadedResult(null)}
              />
            </AppCard>
          ) : null}
        </>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  helper: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  choice: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 13,
    fontWeight: '600',
  },
  skeletons: {
    gap: spacing.md,
  },
  error: {
    fontSize: 13,
    lineHeight: 19,
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  resultValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  impactBox: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#66708040',
    borderRadius: radii.md,
  },
  impactTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  assumption: {
    fontSize: 11,
    lineHeight: 16,
  },
});
