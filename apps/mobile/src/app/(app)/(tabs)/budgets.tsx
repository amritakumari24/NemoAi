import { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import type {
  BudgetResponse,
  CategoryResponse,
  DashboardMonth,
  SavingsGoalResponse,
} from '@nemo/shared';
import { NemoMascot } from '../../../components/mascot/NemoMascot';
import {
  AppCard,
  AppHeader,
  AppModal,
  AppScreen,
  AmountInput,
  DateField,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  TextInput,
} from '../../../components/ui';
import { useAuth } from '../../../contexts/AuthContext';
import { useTheme } from '../../../theme/ThemeContext';
import { radii, spacing } from '../../../theme/tokens';
import {
  apiErrorMessage,
  createBudget,
  createSavingsGoal,
  deleteBudget,
  fetchBudgets,
  fetchCategories,
  fetchSavingsGoals,
  updateBudget,
} from '../../../services/api';
import {
  currentCalendarMonth,
  formatCalendarMonth,
  shiftCalendarMonth,
} from '../../../utils/calendar-month';
import {
  displayCalendarDate,
  formatCalendarDate,
  transactionIsoToLocalDate,
} from '../../../utils/calendar-date';
import {
  formatPaiseAmount,
  paiseToRupees,
  rupeesToPaise,
} from '../../../utils/financial-amount';

interface BudgetFormValues {
  categoryId: string;
  amount: string;
}

interface GoalFormValues {
  name: string;
  target: string;
  targetDate: Date | null;
}

interface ChoiceChipProps {
  label: string;
  selected: boolean;
  onPress(): void;
}

function ChoiceChip({ label, selected, onPress }: ChoiceChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.primary : colors.card,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          { color: selected ? colors.onPrimary : colors.text },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function BudgetCard({
  budget,
  onEdit,
  onDelete,
}: {
  budget: BudgetResponse;
  onEdit(): void;
  onDelete(): void;
}) {
  const { colors } = useTheme();
  return (
    <AppCard padding={spacing.lg}>
      <View style={styles.cardHeading}>
        <View style={styles.cardTitleWrap}>
          <View
            style={[
              styles.categoryDot,
              { backgroundColor: budget.categoryColor ?? colors.primary },
            ]}
          />
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            {budget.categoryName}
          </Text>
        </View>
        <View style={styles.inlineActions}>
          <Pressable accessibilityRole="button" onPress={onEdit} hitSlop={8}>
            <Text style={[styles.actionText, { color: colors.primary }]}>Edit</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onDelete} hitSlop={8}>
            <Text style={[styles.actionText, { color: colors.danger }]}>Delete</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.amountRow}>
        <Text style={[styles.bodyText, { color: colors.text }]}>
          {formatPaiseAmount(budget.spentPaise)} spent
        </Text>
        <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
          of {formatPaiseAmount(budget.limitPaise)}
        </Text>
      </View>
      <ProgressBar value={budget.progressPercent / 100} />
      <Text
        style={[
          styles.statusText,
          { color: budget.isOverspent ? colors.danger : colors.secondaryText },
        ]}
      >
        {budget.isOverspent
          ? `${formatPaiseAmount(budget.overspentPaise)} over budget · ${Math.round(budget.progressPercent)}% used`
          : `${formatPaiseAmount(budget.remainingPaise)} remaining · ${Math.round(budget.progressPercent)}% used`}
      </Text>
    </AppCard>
  );
}

function GoalCard({ goal }: { goal: SavingsGoalResponse }) {
  const { colors } = useTheme();
  const targetDate = goal.targetDate
    ? transactionIsoToLocalDate(goal.targetDate)
    : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${goal.name}, ${formatPaiseAmount(goal.savedPaise)} saved of ${formatPaiseAmount(goal.targetPaise)}`}
      onPress={() =>
        router.push(
      `/(app)/(tabs)/goals/${goal.id}` as import('expo-router').Href,
        )
      }
    >
      <AppCard padding={spacing.lg}>
        <View style={styles.cardHeading}>
          <Text style={[styles.cardTitle, styles.goalTitle, { color: colors.text }]}>
            {goal.name}
          </Text>
          <Text style={[styles.actionText, { color: colors.primary }]}>Details ›</Text>
        </View>
        <View style={styles.amountRow}>
          <Text style={[styles.bodyText, { color: colors.text }]}>
            {formatPaiseAmount(goal.savedPaise)} saved
          </Text>
          <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
            of {formatPaiseAmount(goal.targetPaise)}
          </Text>
        </View>
        <ProgressBar value={goal.progressPercent / 100} />
        <Text style={[styles.statusText, { color: colors.secondaryText }]}>
          {goal.progressPercent}% of target
          {targetDate ? ` · Due ${displayCalendarDate(targetDate)}` : ''}
        </Text>
      </AppCard>
    </Pressable>
  );
}

function initialGoalForm(): GoalFormValues {
  return { name: '', target: '', targetDate: null };
}

export default function BudgetsScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const accessToken = session?.access_token ?? null;
  const userId = session?.user.id ?? null;
  const [month, setMonth] = useState<DashboardMonth>(currentCalendarMonth);
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${userId ?? 'signed-out'}:${month}:${reloadKey}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    budgets: BudgetResponse[];
    categories: CategoryResponse[];
    goals: SavingsGoalResponse[];
  } | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [formVisible, setFormVisible] = useState(false);
  const [formValues, setFormValues] = useState<BudgetFormValues>({
    categoryId: '',
    amount: '',
  });
  const [editingBudget, setEditingBudget] = useState<BudgetResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingBudget, setIsSavingBudget] = useState(false);
  const [budgetToDelete, setBudgetToDelete] = useState<BudgetResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeletingBudget, setIsDeletingBudget] = useState(false);
  const [goalFormVisible, setGoalFormVisible] = useState(false);
  const [goalForm, setGoalForm] = useState<GoalFormValues>(initialGoalForm);
  const [goalFormError, setGoalFormError] = useState<string | null>(null);
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const data = loaded?.key === requestKey ? loaded : null;
  const visibleError = loadError?.key === requestKey ? loadError.message : null;
  const currentMonth = currentCalendarMonth();
  const availableCategories = data?.categories ?? [];
  const budgetsByCategory = useMemo(
    () => new Map((data?.budgets ?? []).map((budget) => [budget.categoryId, budget])),
    [data?.budgets],
  );
  const categoriesForForm = availableCategories.filter((category) => {
    const existing = budgetsByCategory.get(category.id);
    return !existing || existing.id === editingBudget?.id;
  });

  useFocusEffect(
    useCallback(() => {
      if (!accessToken) {
        setLoadError({
          key: requestKey,
          message: 'Sign in again to manage your budgets and savings goals.',
        });
        setIsLoading(false);
        return;
      }
      let active = true;
      setIsLoading(true);
      setLoadError(null);
      void Promise.all([
        fetchBudgets(accessToken, month),
        fetchCategories(accessToken, 'expense'),
        fetchSavingsGoals(accessToken),
      ])
        .then(([budgetResult, categories, goals]) => {
          if (active) {
            setLoaded({
              key: requestKey,
              budgets: budgetResult.budgets,
              categories,
              goals: goals.goals,
            });
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setLoadError({ key: requestKey, message: apiErrorMessage(error) });
          }
        })
        .finally(() => {
          if (active) {
            setIsLoading(false);
          }
        });
      return () => {
        active = false;
      };
    }, [accessToken, month, requestKey]),
  );

  const refresh = () => setReloadKey((current) => current + 1);

  const openAddBudget = () => {
    setEditingBudget(null);
    setFormValues({
      categoryId: categoriesForForm[0]?.id ?? '',
      amount: '',
    });
    setFormError(null);
    setFormVisible(true);
  };

  const openEditBudget = (budget: BudgetResponse) => {
    setEditingBudget(budget);
    setFormValues({
      categoryId: budget.categoryId,
      amount: paiseToRupees(budget.limitPaise),
    });
    setFormError(null);
    setFormVisible(true);
  };

  const submitBudget = async () => {
    if (!accessToken) {
      setFormError('Sign in again before saving this budget.');
      return;
    }
    if (!formValues.categoryId) {
      setFormError('Choose an expense category.');
      return;
    }
    try {
      const limitPaise = rupeesToPaise(formValues.amount);
      if (!limitPaise || limitPaise < 1) {
        setFormError('Enter a budget greater than ₹0.00.');
        return;
      }
      setIsSavingBudget(true);
      setFormError(null);
      if (editingBudget) {
        await updateBudget(accessToken, editingBudget.id, {
          categoryId: formValues.categoryId,
          limitPaise,
        });
      } else {
        await createBudget(accessToken, {
          categoryId: formValues.categoryId,
          month,
          limitPaise,
        });
      }
      setFormVisible(false);
      setEditingBudget(null);
      refresh();
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setIsSavingBudget(false);
    }
  };

  const confirmDeleteBudget = async () => {
    if (!accessToken || !budgetToDelete) {
      setDeleteError('Sign in again before deleting this budget.');
      return;
    }
    setIsDeletingBudget(true);
    setDeleteError(null);
    try {
      await deleteBudget(accessToken, budgetToDelete.id);
      setBudgetToDelete(null);
      refresh();
    } catch (error) {
      setDeleteError(apiErrorMessage(error));
    } finally {
      setIsDeletingBudget(false);
    }
  };

  const submitGoal = async () => {
    if (!accessToken) {
      setGoalFormError('Sign in again before saving this goal.');
      return;
    }
    try {
      const targetPaise = rupeesToPaise(goalForm.target);
      if (!goalForm.name.trim()) {
        setGoalFormError('Enter a name for your goal.');
        return;
      }
      if (!targetPaise || targetPaise < 1) {
        setGoalFormError('Enter a target greater than ₹0.00.');
        return;
      }
      setIsSavingGoal(true);
      setGoalFormError(null);
      await createSavingsGoal(accessToken, {
        name: goalForm.name.trim(),
        targetPaise,
        ...(goalForm.targetDate
          ? { targetDate: formatCalendarDate(goalForm.targetDate) }
          : {}),
      });
      setGoalFormVisible(false);
      setGoalForm(initialGoalForm());
      refresh();
    } catch (error) {
      setGoalFormError(apiErrorMessage(error));
    } finally {
      setIsSavingGoal(false);
    }
  };

  const overspentBudgets = (data?.budgets ?? []).filter(
    (budget) => budget.isOverspent,
  );
  const budgetTotals = (data?.budgets ?? []).reduce(
    (totals, budget) => ({
      spentPaise: totals.spentPaise + BigInt(budget.spentPaise),
      limitPaise: totals.limitPaise + BigInt(budget.limitPaise),
    }),
    { spentPaise: 0n, limitPaise: 0n },
  );
  const remainingBudgetPaise =
    budgetTotals.limitPaise - budgetTotals.spentPaise;
  const budgetTotalsAreSafe =
    budgetTotals.spentPaise <= BigInt(Number.MAX_SAFE_INTEGER) &&
    budgetTotals.limitPaise <= BigInt(Number.MAX_SAFE_INTEGER) &&
    remainingBudgetPaise >= BigInt(Number.MIN_SAFE_INTEGER) &&
    remainingBudgetPaise <= BigInt(Number.MAX_SAFE_INTEGER);
  const overallBudgetProgress =
    budgetTotals.limitPaise > 0n
      ? Number((budgetTotals.spentPaise * 10000n) / budgetTotals.limitPaise) /
        10000
      : 0;

  return (
    <AppScreen>
      <AppHeader
        eyebrow="PLAN WITH CLARITY"
        title="Budgets & goals"
        subtitle="Track your plans against recorded activity and contributions."
        rightAdornment={
          <View style={styles.headerAction}>
            <PrimaryButton label="Add" onPress={openAddBudget} />
          </View>
        }
      />

      <AppCard padding={spacing.lg}>
        <View style={styles.monthSelector}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous budget month"
            onPress={() => setMonth((current) => shiftCalendarMonth(current, -1))}
            style={[styles.monthButton, { backgroundColor: colors.subtle }]}
          >
            <Text style={[styles.monthArrow, { color: colors.text }]}>‹</Text>
          </Pressable>
          <View style={styles.monthTitleWrap}>
            <Text style={[styles.monthEyebrow, { color: colors.secondaryText }]}>
              MONTHLY BUDGETS
            </Text>
            <Text style={[styles.monthTitle, { color: colors.text }]}>
              {formatCalendarMonth(month)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next budget month"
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

      {visibleError ? (
        <ErrorState
          title="Plans unavailable"
          message={visibleError}
          onRetry={refresh}
          retrying={isLoading}
        />
      ) : isLoading && !data ? (
        <AppCard>
          <View style={styles.skeletonList}>
            <LoadingSkeleton height={92} />
            <LoadingSkeleton height={92} />
          </View>
        </AppCard>
      ) : data ? (
        <>
          {data.budgets.length ? (
            <AppCard padding={spacing.lg}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Monthly plan overview
              </Text>
              <View style={styles.amountRow}>
                <Text style={[styles.bodyText, { color: colors.text }]}>
                  {budgetTotalsAreSafe
                    ? formatPaiseAmount(Number(budgetTotals.spentPaise))
                    : 'Unavailable'}
                </Text>
                <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
                  spent of{' '}
                  {budgetTotalsAreSafe
                    ? formatPaiseAmount(Number(budgetTotals.limitPaise))
                    : 'unavailable'}
                </Text>
              </View>
              <ProgressBar value={overallBudgetProgress} />
              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      remainingBudgetPaise < 0n
                        ? colors.danger
                        : colors.secondaryText,
                  },
                ]}
              >
                {budgetTotalsAreSafe
                  ? remainingBudgetPaise >= 0n
                    ? `${formatPaiseAmount(Number(remainingBudgetPaise))} remaining across your plans`
                    : `${formatPaiseAmount(Number(-remainingBudgetPaise))} over your combined limits`
                  : 'Combined totals exceed the supported display range.'}
              </Text>
            </AppCard>
          ) : null}

          <View style={styles.sectionHeading}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Category budgets
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={openAddBudget}
              hitSlop={8}
            >
              <Text style={[styles.actionText, { color: colors.primary }]}>
                + Add category
              </Text>
            </Pressable>
          </View>

          {data.budgets.length ? (
            <View style={styles.cardList}>
              {data.budgets.map((budget) => (
                <BudgetCard
                  key={budget.id}
                  budget={budget}
                  onEdit={() => openEditBudget(budget)}
                  onDelete={() => {
                    setBudgetToDelete(budget);
                    setDeleteError(null);
                  }}
                />
              ))}
            </View>
          ) : (
            <AppCard>
              <EmptyState
                title="No budgets for this month"
                description="Choose a category and set a monthly limit. Progress uses only saved expense transactions."
                illustration={<NemoMascot expression="thinking" size={88} />}
                action={
                  <PrimaryButton
                    label="Create a budget"
                    onPress={openAddBudget}
                  />
                }
              />
            </AppCard>
          )}

          {overspentBudgets.length ? (
            <AppCard padding={spacing.lg}>
              <View style={styles.nemoNotice}>
                <NemoMascot expression="concerned" size={62} />
                <Text style={[styles.noticeCopy, { color: colors.secondaryText }]}>
                  Recorded spending is above {overspentBudgets.length === 1 ? 'a limit' : 'some limits'} this month. You can adjust a plan if it no longer fits; unrecorded transactions are not included.
                </Text>
              </View>
            </AppCard>
          ) : null}

          <View style={styles.sectionHeading}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Savings goals
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setGoalForm(initialGoalForm());
                setGoalFormError(null);
                setGoalFormVisible(true);
              }}
              hitSlop={8}
            >
              <Text style={[styles.actionText, { color: colors.primary }]}>
                + Add goal
              </Text>
            </Pressable>
          </View>

          {data.goals.length ? (
            <View style={styles.cardList}>
              {data.goals.map((goal) => (
                <GoalCard key={goal.id} goal={goal} />
              ))}
            </View>
          ) : (
            <AppCard>
              <EmptyState
                title="Start with a goal"
                description="Set a target and deadline that work for you. Progress updates when you record contributions."
                illustration={<NemoMascot expression="happy" size={88} />}
                action={
                  <SecondaryButton
                    label="Create a savings goal"
                    onPress={() => {
                      setGoalForm(initialGoalForm());
                      setGoalFormError(null);
                      setGoalFormVisible(true);
                    }}
                  />
                }
              />
            </AppCard>
          )}
        </>
      ) : null}

      <Text style={[styles.disclaimer, { color: colors.secondaryText }]}>
        Budget progress reflects saved expenses. Goal progress reflects recorded contributions; neither is a verified bank balance.
      </Text>

      <AppModal
        visible={formVisible}
        title={editingBudget ? 'Edit budget' : 'Create monthly budget'}
        onClose={() => {
          setFormVisible(false);
          setEditingBudget(null);
        }}
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>
          Expense category
        </Text>
        {categoriesForForm.length ? (
          <View style={styles.chipRow}>
            {categoriesForForm.map((category) => (
              <ChoiceChip
                key={category.id}
                label={category.name}
                selected={formValues.categoryId === category.id}
                onPress={() =>
                  setFormValues((current) => ({
                    ...current,
                    categoryId: category.id,
                  }))
                }
              />
            ))}
          </View>
        ) : (
          <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
            Every active expense category already has a budget for this month.
          </Text>
        )}
        <AmountInput
          label="Monthly limit"
          value={formValues.amount}
          onChangeText={(amount) =>
            setFormValues((current) => ({ ...current, amount }))
          }
          placeholder="0.00"
          helperText={`For ${formatCalendarMonth(month)}. Amounts are stored in paise.`}
        />
        {formError ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {formError}
          </Text>
        ) : null}
        <PrimaryButton
          label={editingBudget ? 'Save changes' : 'Save budget'}
          loading={isSavingBudget}
          disabled={!categoriesForForm.length}
          onPress={submitBudget}
        />
      </AppModal>

      <AppModal
        visible={budgetToDelete !== null}
        title="Delete budget?"
        onClose={() => setBudgetToDelete(null)}
      >
        <Text style={[styles.bodyText, { color: colors.secondaryText }]}>
          This removes the monthly limit for {budgetToDelete?.categoryName}. Saved transactions are not changed.
        </Text>
        {deleteError ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {deleteError}
          </Text>
        ) : null}
        <View style={styles.modalActions}>
          <SecondaryButton
            label="Keep budget"
            disabled={isDeletingBudget}
            onPress={() => setBudgetToDelete(null)}
          />
          <PrimaryButton
            label="Delete budget"
            loading={isDeletingBudget}
            onPress={confirmDeleteBudget}
          />
        </View>
      </AppModal>

      <AppModal
        visible={goalFormVisible}
        title="Create savings goal"
        onClose={() => setGoalFormVisible(false)}
      >
        <TextInput
          label="Goal name"
          value={goalForm.name}
          onChangeText={(name) =>
            setGoalForm((current) => ({ ...current, name: name.slice(0, 100) }))
          }
          placeholder="For example, emergency fund"
          autoCapitalize="sentences"
        />
        <AmountInput
          label="Target amount"
          value={goalForm.target}
          onChangeText={(target) =>
            setGoalForm((current) => ({ ...current, target }))
          }
          placeholder="0.00"
          helperText="Enter rupees with up to two decimal places."
        />
        <DateField
          label="Target date (optional)"
          value={goalForm.targetDate}
          onChange={(targetDate) =>
            setGoalForm((current) => ({ ...current, targetDate }))
          }
          allowClear
        />
        {goalFormError ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {goalFormError}
          </Text>
        ) : null}
        <PrimaryButton
          label="Create goal"
          loading={isSavingGoal}
          onPress={submitGoal}
        />
      </AppModal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  headerAction: {
    minWidth: 76,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  monthButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  monthArrow: {
    marginTop: -4,
    fontSize: 28,
    lineHeight: 32,
  },
  monthTitleWrap: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
  monthEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  actionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  cardList: {
    gap: spacing.md,
  },
  cardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  categoryDot: {
    width: 9,
    height: 9,
    borderRadius: radii.pill,
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  goalTitle: {
    flex: 1,
  },
  inlineActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  amountRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  bodyText: {
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryText: {
    fontSize: 13,
    lineHeight: 19,
  },
  statusText: {
    marginTop: spacing.sm,
    fontSize: 12,
    lineHeight: 18,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  skeletonList: {
    gap: spacing.md,
  },
  nemoNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  noticeCopy: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
});
