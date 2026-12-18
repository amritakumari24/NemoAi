import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ageRanges,
  employmentStatuses,
  expenseCategories,
  onboardingCommitmentsSchema,
  onboardingCompletionSchema,
  onboardingDraftDataSchema,
  onboardingExpensesSchema,
  onboardingGoalsSchema,
  onboardingIncomeSchema,
  onboardingPersonalSchema,
  onboardingSteps,
  paymentFrequencies,
  type FinancialGoal,
  type OnboardingData,
  type OnboardingStep,
} from '@nemo/shared';
import {
  AmountInput,
  AppCard,
  AppHeader,
  AppScreen,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  TextInput,
} from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useProfile } from '../../contexts/ProfileContext';
import { useTheme } from '../../theme/ThemeContext';
import { spacing } from '../../theme/tokens';
import {
  paiseToRupees,
  rupeesToPaise,
} from '../../utils/financial-amount';

type AgeRange = (typeof ageRanges)[number];
type EmploymentStatus = (typeof employmentStatuses)[number];
type PaymentFrequency = (typeof paymentFrequencies)[number];
type ExpenseCategory = (typeof expenseCategories)[number];

interface OnboardingForm {
  personal: {
    fullName: string;
    ageRange: AgeRange | null;
    occupation: string;
    employmentStatus: EmploymentStatus | null;
  };
  income: {
    monthlyIncome: string;
    source: string;
    additionalIncome: string;
    paymentFrequency: PaymentFrequency | null;
  };
  expenses: Record<ExpenseCategory, string>;
  commitments: {
    existingSavings: string;
    debt: string;
    monthlyRepayments: string;
    otherObligations: string;
  };
  goals: FinancialGoal[];
}

const ageOptions: { value: AgeRange; label: string }[] = [
  { value: 'under_18', label: 'Under 18' },
  { value: '18_24', label: '18-24' },
  { value: '25_34', label: '25-34' },
  { value: '35_44', label: '35-44' },
  { value: '45_54', label: '45-54' },
  { value: '55_64', label: '55-64' },
  { value: '65_plus', label: '65+' },
];

const employmentOptions: { value: EmploymentStatus; label: string }[] = [
  { value: 'employed', label: 'Employed' },
  { value: 'self_employed', label: 'Self-employed' },
  { value: 'unemployed', label: 'Unemployed' },
  { value: 'student', label: 'Student' },
  { value: 'retired', label: 'Retired' },
  { value: 'homemaker', label: 'Homemaker' },
  { value: 'other', label: 'Other' },
];

const frequencyOptions: { value: PaymentFrequency; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'semimonthly', label: 'Twice monthly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'irregular', label: 'Irregular' },
  { value: 'none', label: 'No income' },
];

const goalOptions: { value: FinancialGoal; label: string }[] = [
  { value: 'build_savings', label: 'Build savings' },
  { value: 'reduce_expenses', label: 'Reduce expenses' },
  { value: 'reduce_debt', label: 'Reduce debt' },
  { value: 'save_for_purchase', label: 'Save for a purchase' },
];

const expenseLabels: Record<ExpenseCategory, string> = {
  housing: 'Housing',
  food: 'Food',
  groceries: 'Groceries',
  transport: 'Transport',
  utilities: 'Utilities',
  shopping: 'Shopping',
  entertainment: 'Entertainment',
  subscriptions: 'Subscriptions',
  healthcare: 'Healthcare',
  other: 'Other',
};

const stepTitles: Record<OnboardingStep, string> = {
  personal: 'About you',
  income: 'Your income',
  expenses: 'Monthly expenses',
  commitments: 'Financial commitments',
  goals: 'Your goals',
};

const stepDescriptions: Record<OnboardingStep, string> = {
  personal: 'A few details help Nemo make your experience more relevant.',
  income: 'Share your monthly income. You can update it whenever it changes.',
  expenses: 'Add any monthly spending you know. This step is optional.',
  commitments: 'Include savings, debt, or obligations if you would like.',
  goals: 'Choose at least one goal to complete your financial profile.',
};

function createForm(data: OnboardingData): OnboardingForm {
  const expenses = Object.fromEntries(
    expenseCategories.map((category) => [
      category,
      paiseToRupees(data.expenses?.[category]),
    ]),
  ) as Record<ExpenseCategory, string>;

  return {
    personal: {
      fullName: data.personal?.fullName ?? '',
      ageRange: data.personal?.ageRange ?? null,
      occupation: data.personal?.occupation ?? '',
      employmentStatus: data.personal?.employmentStatus ?? null,
    },
    income: {
      monthlyIncome: paiseToRupees(data.income?.monthlyIncomePaise),
      source: data.income?.source ?? '',
      additionalIncome: paiseToRupees(data.income?.additionalIncomePaise),
      paymentFrequency: data.income?.paymentFrequency ?? null,
    },
    expenses,
    commitments: {
      existingSavings: paiseToRupees(data.commitments?.existingSavingsPaise),
      debt: paiseToRupees(data.commitments?.debtPaise),
      monthlyRepayments: paiseToRupees(
        data.commitments?.monthlyRepaymentsPaise,
      ),
      otherObligations: data.commitments?.otherObligations ?? '',
    },
    goals: data.goals ?? [],
  };
}

function toDraftData(form: OnboardingForm) {
  const optionalText = (value: string) => value.trim() || null;
  const optionalAmount = (value: string) => rupeesToPaise(value) ?? null;

  return {
    personal: {
      fullName: optionalText(form.personal.fullName),
      ageRange: form.personal.ageRange,
      occupation: optionalText(form.personal.occupation),
      employmentStatus: form.personal.employmentStatus,
    },
    income: {
      monthlyIncomePaise: optionalAmount(form.income.monthlyIncome),
      source: optionalText(form.income.source),
      additionalIncomePaise: optionalAmount(form.income.additionalIncome),
      paymentFrequency: form.income.paymentFrequency,
    },
    expenses: Object.fromEntries(
      expenseCategories.map((category) => [
        category,
        optionalAmount(form.expenses[category]),
      ]),
    ),
    commitments: {
      existingSavingsPaise: optionalAmount(form.commitments.existingSavings),
      debtPaise: optionalAmount(form.commitments.debt),
      monthlyRepaymentsPaise: optionalAmount(
        form.commitments.monthlyRepayments,
      ),
      otherObligations: optionalText(form.commitments.otherObligations),
    },
    goals: form.goals,
  };
}

function toCompletionData(form: OnboardingForm) {
  return onboardingCompletionSchema.parse({
    personal: onboardingPersonalSchema.parse({
      fullName: form.personal.fullName,
      ageRange: form.personal.ageRange,
      occupation: form.personal.occupation,
      employmentStatus: form.personal.employmentStatus,
    }),
    income: onboardingIncomeSchema.parse({
      monthlyIncomePaise: rupeesToPaise(form.income.monthlyIncome),
      source: form.income.source,
      additionalIncomePaise: rupeesToPaise(form.income.additionalIncome),
      paymentFrequency: form.income.paymentFrequency,
    }),
    expenses: onboardingExpensesSchema.parse(
      Object.fromEntries(
        expenseCategories.map((category) => [
          category,
          rupeesToPaise(form.expenses[category]),
        ]),
      ),
    ),
    commitments: onboardingCommitmentsSchema.parse({
      existingSavingsPaise: rupeesToPaise(
        form.commitments.existingSavings,
      ),
      debtPaise: rupeesToPaise(form.commitments.debt),
      monthlyRepaymentsPaise: rupeesToPaise(
        form.commitments.monthlyRepayments,
      ),
      ...(form.commitments.otherObligations.trim()
        ? { otherObligations: form.commitments.otherObligations }
        : {}),
    }),
    goals: form.goals,
  });
}

function validateStep(form: OnboardingForm, step: OnboardingStep): void {
  if (step === 'personal') {
    onboardingPersonalSchema.parse(form.personal);
  } else if (step === 'income') {
    onboardingIncomeSchema.parse({
      monthlyIncomePaise: rupeesToPaise(form.income.monthlyIncome),
      source: form.income.source,
      additionalIncomePaise: rupeesToPaise(form.income.additionalIncome),
      paymentFrequency: form.income.paymentFrequency,
    });
  } else if (step === 'expenses') {
    onboardingExpensesSchema.parse(
      Object.fromEntries(
        expenseCategories.map((category) => [
          category,
          rupeesToPaise(form.expenses[category]),
        ]),
      ),
    );
  } else if (step === 'commitments') {
    onboardingCommitmentsSchema.parse({
      existingSavingsPaise: rupeesToPaise(
        form.commitments.existingSavings,
      ),
      debtPaise: rupeesToPaise(form.commitments.debt),
      monthlyRepaymentsPaise: rupeesToPaise(
        form.commitments.monthlyRepayments,
      ),
      ...(form.commitments.otherObligations.trim()
        ? { otherObligations: form.commitments.otherObligations }
        : {}),
    });
  } else {
    onboardingGoalsSchema.parse(form.goals);
  }
}

function firstValidationMessage(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'issues' in error &&
    Array.isArray(error.issues)
  ) {
    const firstIssue: unknown = error.issues[0];
    if (
      typeof firstIssue === 'object' &&
      firstIssue !== null &&
      'message' in firstIssue &&
      typeof firstIssue.message === 'string'
    ) {
      return firstIssue.message;
    }
  }
  return error instanceof Error ? error.message : 'Check the information and try again.';
}

interface ChoiceOption<T extends string> {
  value: T;
  label: string;
}

function ChoicePicker<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: readonly ChoiceOption<T>[];
  onChange(value: T): void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: colors.text }]}>{label}</Text>
      <View style={styles.choices}>
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={option.value}
              onPress={() => onChange(option.value)}
              style={[
                styles.choice,
                {
                  backgroundColor: selected ? colors.primary : colors.card,
                  borderColor: selected ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.choiceText,
                  { color: selected ? colors.onPrimary : colors.text },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function OnboardingScreen() {
  const { profile, saveProgress } = useProfile();
  const { signOut } = useAuth();
  const params = useLocalSearchParams<{ edit?: string }>();
  const { colors } = useTheme();
  const [form, setForm] = useState<OnboardingForm>(() => createForm({}));
  const [step, setStep] = useState<OnboardingStep>('personal');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const initializedForUser = useRef<string | null>(null);
  const editing = params.edit === 'true' || profile?.onboarding.status === 'completed';

  useEffect(() => {
    if (!profile || initializedForUser.current === profile.id) {
      return;
    }
    initializedForUser.current = profile.id;
    setForm(createForm(profile.onboarding.data));
    setStep(
      profile.onboarding.status === 'completed' && params.edit === 'true'
        ? 'personal'
        : profile.onboarding.currentStep,
    );
  }, [params.edit, profile]);

  const updatePersonal = <K extends keyof OnboardingForm['personal']>(
    key: K,
    value: OnboardingForm['personal'][K],
  ) => {
    setForm((current) => ({
      ...current,
      personal: { ...current.personal, [key]: value },
    }));
  };

  const updateIncome = <K extends keyof OnboardingForm['income']>(
    key: K,
    value: OnboardingForm['income'][K],
  ) => {
    setForm((current) => ({
      ...current,
      income: { ...current.income, [key]: value },
    }));
  };

  const persist = async (
    nextStep: OnboardingStep,
    complete = false,
  ): Promise<boolean> => {
    setError(null);
    setNotice(null);
    setIsSaving(true);
    try {
      if (complete) {
        const data = toCompletionData(form);
        await saveProgress({ currentStep: nextStep, data, complete: true });
        router.replace('/(app)/(tabs)');
      } else {
        const data = onboardingDraftDataSchema.parse(toDraftData(form));
        await saveProgress({ currentStep: nextStep, data, complete: false });
        setNotice('Your progress is saved securely.');
      }
      return true;
    } catch (saveError) {
      setError(firstValidationMessage(saveError));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const continueStep = async () => {
    try {
      validateStep(form, step);
      const currentIndex = onboardingSteps.indexOf(step);
      const nextStep = onboardingSteps[currentIndex + 1];
      if (!nextStep) {
        await persist(step, true);
      } else {
        if (await persist(nextStep)) {
          setStep(nextStep);
        }
      }
    } catch (validationError) {
      setError(firstValidationMessage(validationError));
    }
  };

  const goBack = () => {
    setError(null);
    setNotice(null);
    const currentIndex = onboardingSteps.indexOf(step);
    const previousStep = onboardingSteps[currentIndex - 1];
    if (previousStep) {
      setStep(previousStep);
    }
  };

  const saveAndSignOut = async () => {
    try {
      if (await persist(step)) {
        await signOut();
      }
    } catch (signOutError) {
      setError(firstValidationMessage(signOutError));
    }
  };

  const renderStep = () => {
    if (step === 'personal') {
      return (
        <View style={styles.form}>
          <TextInput
            autoCapitalize="words"
            label="Full name"
            onChangeText={(value) => updatePersonal('fullName', value)}
            placeholder="Your name"
            value={form.personal.fullName}
          />
          <ChoicePicker
            label="Age range"
            onChange={(value) => updatePersonal('ageRange', value)}
            options={ageOptions}
            value={form.personal.ageRange}
          />
          <TextInput
            autoCapitalize="words"
            label="Occupation"
            onChangeText={(value) => updatePersonal('occupation', value)}
            placeholder="For example, designer"
            value={form.personal.occupation}
          />
          <ChoicePicker
            label="Employment status"
            onChange={(value) => updatePersonal('employmentStatus', value)}
            options={employmentOptions}
            value={form.personal.employmentStatus}
          />
        </View>
      );
    }

    if (step === 'income') {
      return (
        <View style={styles.form}>
          <AmountInput
            helperText="Enter rupees; amounts are stored as integer paise."
            label="Monthly income"
            onChangeText={(value) => updateIncome('monthlyIncome', value)}
            placeholder="0"
            value={form.income.monthlyIncome}
          />
          <TextInput
            autoCapitalize="sentences"
            label="Main income source"
            onChangeText={(value) => updateIncome('source', value)}
            placeholder="For example, salary"
            value={form.income.source}
          />
          <AmountInput
            label="Additional monthly income (optional)"
            onChangeText={(value) => updateIncome('additionalIncome', value)}
            placeholder="0"
            value={form.income.additionalIncome}
          />
          <ChoicePicker
            label="How often are you paid?"
            onChange={(value) => updateIncome('paymentFrequency', value)}
            options={frequencyOptions}
            value={form.income.paymentFrequency}
          />
        </View>
      );
    }

    if (step === 'expenses') {
      return (
        <View style={styles.form}>
          {expenseCategories.map((category) => (
            <AmountInput
              key={category}
              label={expenseLabels[category]}
              onChangeText={(value) =>
                setForm((current) => ({
                  ...current,
                  expenses: { ...current.expenses, [category]: value },
                }))
              }
              placeholder="Optional"
              value={form.expenses[category]}
            />
          ))}
        </View>
      );
    }

    if (step === 'commitments') {
      return (
        <View style={styles.form}>
          <AmountInput
            label="Existing savings"
            onChangeText={(value) =>
              setForm((current) => ({
                ...current,
                commitments: { ...current.commitments, existingSavings: value },
              }))
            }
            placeholder="Optional"
            value={form.commitments.existingSavings}
          />
          <AmountInput
            label="Debt"
            onChangeText={(value) =>
              setForm((current) => ({
                ...current,
                commitments: { ...current.commitments, debt: value },
              }))
            }
            placeholder="Optional"
            value={form.commitments.debt}
          />
          <AmountInput
            label="Monthly repayments"
            onChangeText={(value) =>
              setForm((current) => ({
                ...current,
                commitments: {
                  ...current.commitments,
                  monthlyRepayments: value,
                },
              }))
            }
            placeholder="Optional"
            value={form.commitments.monthlyRepayments}
          />
          <TextInput
            autoCapitalize="sentences"
            label="Other obligations"
            multiline
            onChangeText={(value) =>
              setForm((current) => ({
                ...current,
                commitments: {
                  ...current.commitments,
                  otherObligations: value,
                },
              }))
            }
            placeholder="Optional"
            value={form.commitments.otherObligations}
          />
        </View>
      );
    }

    return (
      <View style={styles.form}>
        <View style={styles.choices}>
          {goalOptions.map((option) => {
            const selected = form.goals.includes(option.value);
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                key={option.value}
                onPress={() =>
                  setForm((current) => ({
                    ...current,
                    goals: selected
                      ? current.goals.filter((goal) => goal !== option.value)
                      : [...current.goals, option.value],
                  }))
                }
                style={[
                  styles.choice,
                  {
                    backgroundColor: selected ? colors.primary : colors.card,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.choiceText,
                    { color: selected ? colors.onPrimary : colors.text },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  };

  const currentIndex = onboardingSteps.indexOf(step);
  const completedSteps = currentIndex + 1;

  return (
    <AppScreen>
      <AppHeader
        eyebrow={editing ? 'FINANCIAL PROFILE' : 'GETTING STARTED'}
        title={editing ? 'Edit your details' : "Let's get to know you"}
        subtitle="Your information stays private and can be changed anytime."
      />
      <ProgressBar
        label={`Step ${completedSteps} of ${onboardingSteps.length} · ${stepTitles[step]}`}
        value={completedSteps / onboardingSteps.length}
      />
      <AppCard>
        <Text style={[styles.stepTitle, { color: colors.text }]}>
          {stepTitles[step]}
        </Text>
        <Text style={[styles.description, { color: colors.secondaryText }]}>
          {stepDescriptions[step]}
        </Text>
        {renderStep()}
        {error ? (
          <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.danger }]}>
            {error}
          </Text>
        ) : null}
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: colors.accent }]}>
            {notice}
          </Text>
        ) : null}
        <View style={styles.actions}>
          {currentIndex > 0 ? (
            <SecondaryButton label="Back" onPress={goBack} />
          ) : null}
          <PrimaryButton
            label={step === 'goals' ? 'Complete profile' : 'Continue'}
            loading={isSaving}
            onPress={() => void continueStep()}
          />
          <SecondaryButton
            label="Save progress"
            loading={isSaving}
            onPress={() => void persist(step)}
          />
          {!editing ? (
            <SecondaryButton
              label="Save & sign out"
              loading={isSaving}
              onPress={() => void saveAndSignOut()}
            />
          ) : null}
        </View>
      </AppCard>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  stepTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  description: {
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
    fontSize: 14,
    lineHeight: 21,
  },
  form: {
    gap: spacing.lg,
  },
  fieldGroup: {
    gap: spacing.sm,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  choice: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: 22,
  },
  choiceText: {
    fontSize: 13,
    fontWeight: '600',
  },
  error: {
    marginTop: spacing.lg,
    fontSize: 13,
    lineHeight: 19,
  },
  notice: {
    marginTop: spacing.lg,
    fontSize: 13,
    fontWeight: '600',
  },
  actions: {
    gap: spacing.md,
    marginTop: spacing.xl,
  },
});
