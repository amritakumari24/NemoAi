import { useCallback, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import type { SavingsGoalResponse } from '@nemo/shared';
import { NemoMascot } from '../../../../components/mascot/NemoMascot';
import {
  AppCard,
  AppHeader,
  AppModal,
  AppScreen,
  AmountInput,
  DateField,
  ErrorState,
  LoadingSkeleton,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  TextInput,
} from '../../../../components/ui';
import { useAuth } from '../../../../contexts/AuthContext';
import { useTheme } from '../../../../theme/ThemeContext';
import { spacing } from '../../../../theme/tokens';
import {
  addSavingsGoalContribution,
  apiErrorMessage,
  deleteSavingsGoal,
  fetchSavingsGoals,
  updateSavingsGoal,
} from '../../../../services/api';
import {
  displayCalendarDate,
  formatCalendarDate,
  transactionIsoToLocalDate,
} from '../../../../utils/calendar-date';
import {
  formatPaiseAmount,
  paiseToRupees,
  rupeesToPaise,
} from '../../../../utils/financial-amount';
import { triggerSuccessHaptic } from '../../../../utils/haptic-feedback';

interface GoalFormValues {
  name: string;
  target: string;
  targetDate: Date | null;
}

function milestoneMessage(
  milestones: number[],
  goal: SavingsGoalResponse,
): string {
  const highestMilestone = milestones.at(-1);
  if (highestMilestone === 100 && goal.progressPercent > 100) {
    return `You reached the ${highestMilestone}% milestone. Your recorded savings are ${formatPaiseAmount(goal.savedPaise)}, which is ${formatPaiseAmount(goal.savedPaise - goal.targetPaise)} above the target.`;
  }
  if (highestMilestone) {
    return `You reached ${highestMilestone}% of this goal. Your recorded progress is now ${goal.progressPercent}%.`;
  }
  return `Contribution recorded. Your saved progress is now ${goal.progressPercent}%.`;
}

export default function SavingsGoalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goalId = Array.isArray(id) ? id[0] : id;
  const { session } = useAuth();
  const { colors } = useTheme();
  const accessToken = session?.access_token ?? null;
  const userId = session?.user.id ?? null;
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${userId ?? 'signed-out'}:${goalId ?? 'missing'}:${reloadKey}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    goal: SavingsGoalResponse;
  } | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [formVisible, setFormVisible] = useState(false);
  const [formValues, setFormValues] = useState<GoalFormValues>({
    name: '',
    target: '',
    targetDate: null,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [contributionVisible, setContributionVisible] = useState(false);
  const [contributionAmount, setContributionAmount] = useState('');
  const [contributionError, setContributionError] = useState<string | null>(null);
  const [isContributing, setIsContributing] = useState(false);
  const [milestoneNotice, setMilestoneNotice] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const goal = loaded?.key === requestKey ? loaded.goal : null;
  const visibleError = loadError?.key === requestKey ? loadError.message : null;

  useFocusEffect(
    useCallback(() => {
      if (!accessToken || !goalId) {
        setLoadError({
          key: requestKey,
          message: !accessToken
            ? 'Sign in again to view this savings goal.'
            : 'This savings goal link is incomplete.',
        });
        setIsLoading(false);
        return;
      }
      let active = true;
      setIsLoading(true);
      setLoadError(null);
      void fetchSavingsGoals(accessToken)
        .then((result) => {
          if (!active) {
            return;
          }
          const matchingGoal = result.goals.find((item) => item.id === goalId);
          if (matchingGoal) {
            setLoaded({ key: requestKey, goal: matchingGoal });
          } else {
            setLoadError({
              key: requestKey,
              message: 'This savings goal is no longer available.',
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
    }, [accessToken, goalId, requestKey]),
  );

  const refresh = () => setReloadKey((current) => current + 1);

  const openEditForm = () => {
    if (!goal) {
      return;
    }
    setFormValues({
      name: goal.name,
      target: paiseToRupees(goal.targetPaise),
      targetDate: goal.targetDate
        ? transactionIsoToLocalDate(goal.targetDate)
        : null,
    });
    setFormError(null);
    setFormVisible(true);
  };

  const submitEdit = async () => {
    if (!accessToken || !goal) {
      setFormError('Sign in again before saving this goal.');
      return;
    }
    try {
      const targetPaise = rupeesToPaise(formValues.target);
      if (!formValues.name.trim()) {
        setFormError('Enter a name for your goal.');
        return;
      }
      if (!targetPaise || targetPaise < 1) {
        setFormError('Enter a target greater than ₹0.00.');
        return;
      }
      setIsSaving(true);
      setFormError(null);
      await updateSavingsGoal(accessToken, goal.id, {
        name: formValues.name.trim(),
        targetPaise,
        targetDate: formValues.targetDate
          ? formatCalendarDate(formValues.targetDate)
          : null,
      });
      setFormVisible(false);
      refresh();
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const submitContribution = async () => {
    if (!accessToken || !goal) {
      setContributionError('Sign in again before adding a contribution.');
      return;
    }
    try {
      const amountPaise = rupeesToPaise(contributionAmount);
      if (!amountPaise || amountPaise < 1) {
        setContributionError('Enter a contribution greater than ₹0.00.');
        return;
      }
      setIsContributing(true);
      setContributionError(null);
      const result = await addSavingsGoalContribution(accessToken, goal.id, {
        amountPaise,
      });
      setLoaded({ key: requestKey, goal: result.goal });
      setMilestoneNotice(
        milestoneMessage(result.milestonesReached, result.goal),
      );
      setContributionVisible(false);
      setContributionAmount('');
      triggerSuccessHaptic();
    } catch (error) {
      setContributionError(apiErrorMessage(error));
    } finally {
      setIsContributing(false);
    }
  };

  const confirmDelete = async () => {
    if (!accessToken || !goal) {
      setDeleteError('Sign in again before deleting this goal.');
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteSavingsGoal(accessToken, goal.id);
      router.back();
    } catch (error) {
      setDeleteError(apiErrorMessage(error));
    } finally {
      setIsDeleting(false);
    }
  };

  const targetDate = goal?.targetDate
    ? transactionIsoToLocalDate(goal.targetDate)
    : null;

  return (
    <AppScreen>
      <AppHeader
        eyebrow="SAVINGS GOAL"
        title={goal?.name ?? 'Goal details'}
        subtitle="Your contributions are recorded as integer paise."
        showBack
        rightAdornment={
          goal ? (
            <Pressable
              accessibilityRole="button"
              onPress={openEditForm}
              hitSlop={8}
            >
              <Text style={[styles.actionText, { color: colors.primary }]}>
                Edit
              </Text>
            </Pressable>
          ) : null
        }
      />

      {visibleError ? (
        <ErrorState
          title="Goal unavailable"
          message={visibleError}
          onRetry={refresh}
          retrying={isLoading}
        />
      ) : isLoading && !goal ? (
        <AppCard>
          <View style={styles.skeletonList}>
            <LoadingSkeleton height={24} width="70%" />
            <LoadingSkeleton height={52} />
            <LoadingSkeleton height={8} />
          </View>
        </AppCard>
      ) : goal ? (
        <>
          <AppCard>
            <View style={styles.goalHero}>
              <NemoMascot
                expression={milestoneNotice ? 'excited' : 'happy'}
                size={90}
              />
              <View style={styles.heroCopy}>
                <Text style={[styles.savedAmount, { color: colors.text }]}>
                  {formatPaiseAmount(goal.savedPaise)}
                </Text>
                <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
                  saved toward {formatPaiseAmount(goal.targetPaise)}
                </Text>
              </View>
            </View>
            <ProgressBar value={goal.progressPercent / 100} />
            <View style={styles.progressFooter}>
              <Text style={[styles.progressPercent, { color: colors.primary }]}>
                {goal.progressPercent}%
              </Text>
              <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
                {goal.status}
              </Text>
            </View>
            {goal.progressPercent > 100 ? (
              <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
                Your recorded savings are {formatPaiseAmount(goal.savedPaise - goal.targetPaise)} above the target. The progress shown reflects the actual saved total.
              </Text>
            ) : null}
            {milestoneNotice ? (
              <View style={[styles.milestoneBox, { backgroundColor: colors.subtle }]}>
                <Text style={[styles.milestoneText, { color: colors.text }]}>
                  {milestoneNotice}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss milestone message"
                  hitSlop={8}
                  onPress={() => setMilestoneNotice(null)}
                >
                  <Text style={[styles.dismissText, { color: colors.primary }]}>
                    Dismiss
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </AppCard>

          <AppCard>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Goal details
            </Text>
            <View style={styles.detailRow}>
              <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
                Target amount
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {formatPaiseAmount(goal.targetPaise)}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
                Deadline
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {targetDate ? displayCalendarDate(targetDate) : 'No deadline'}
              </Text>
            </View>
            <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
              Contributions update this saved total. Nemo does not assume these funds are held in a verified account.
            </Text>
          </AppCard>

          <PrimaryButton
            label="Add contribution"
            onPress={() => {
              setContributionAmount('');
              setContributionError(null);
              setContributionVisible(true);
            }}
          />

          <AppCard>
            {isConfirmingDelete ? (
              <>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Delete this goal?
                </Text>
                <Text style={[styles.secondaryText, { color: colors.secondaryText }]}>
                  This removes the goal and its saved progress. Transactions are not changed.
                </Text>
                {deleteError ? (
                  <Text style={[styles.errorText, { color: colors.danger }]}>
                    {deleteError}
                  </Text>
                ) : null}
                <View style={styles.actionRow}>
                  <SecondaryButton
                    label="Keep goal"
                    disabled={isDeleting}
                    onPress={() => setIsConfirmingDelete(false)}
                  />
                  <PrimaryButton
                    label="Confirm delete"
                    loading={isDeleting}
                    onPress={confirmDelete}
                  />
                </View>
              </>
            ) : (
              <SecondaryButton
                label="Delete goal"
                onPress={() => {
                  setIsConfirmingDelete(true);
                  setDeleteError(null);
                }}
              />
            )}
          </AppCard>
        </>
      ) : null}

      <AppModal
        visible={formVisible}
        title="Edit savings goal"
        onClose={() => setFormVisible(false)}
      >
        <TextInput
          label="Goal name"
          value={formValues.name}
          onChangeText={(name) =>
            setFormValues((current) => ({ ...current, name: name.slice(0, 100) }))
          }
          placeholder="Goal name"
          autoCapitalize="sentences"
        />
        <AmountInput
          label="Target amount"
          value={formValues.target}
          onChangeText={(target) =>
            setFormValues((current) => ({ ...current, target }))
          }
          placeholder="0.00"
        />
        <DateField
          label="Target date (optional)"
          value={formValues.targetDate}
          onChange={(targetDate) =>
            setFormValues((current) => ({ ...current, targetDate }))
          }
          allowClear
        />
        {formError ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {formError}
          </Text>
        ) : null}
        <PrimaryButton
          label="Save changes"
          loading={isSaving}
          onPress={submitEdit}
        />
      </AppModal>

      <AppModal
        visible={contributionVisible}
        title="Add a contribution"
        onClose={() => setContributionVisible(false)}
      >
        <AmountInput
          label="Contribution amount"
          value={contributionAmount}
          onChangeText={setContributionAmount}
          placeholder="0.00"
          helperText="A contribution may take progress above the target; the saved total remains visible."
        />
        {contributionError ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {contributionError}
          </Text>
        ) : null}
        <PrimaryButton
          label="Record contribution"
          loading={isContributing}
          onPress={submitContribution}
        />
      </AppModal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  actionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  goalHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heroCopy: {
    flex: 1,
  },
  savedAmount: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  secondaryText: {
    fontSize: 13,
    lineHeight: 20,
  },
  progressFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  progressPercent: {
    fontSize: 18,
    fontWeight: '700',
  },
  milestoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
  },
  milestoneText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  dismissText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  skeletonList: {
    gap: spacing.md,
  },
});
