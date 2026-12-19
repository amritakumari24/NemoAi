import { z } from 'zod';

export const APP_NAME = 'Nemo AI';

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('nemo-ai-backend'),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

const emailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address.')
  .max(254)
  .transform((email) => email.toLowerCase());

export const signUpSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Enter your name.').max(80),
    email: emailSchema,
    password: z
      .string()
      .min(12, 'Use at least 12 characters for your password.')
      .max(128, 'Password must be 128 characters or fewer.'),
  })
  .strict();

export const signInSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password.').max(128),
  })
  .strict();

export const passwordResetRequestSchema = z
  .object({ email: emailSchema })
  .strict();
export const passwordResetConfirmSchema = z.object({
  token: z.string().min(32).max(256),
  password: z.string().min(12).max(128),
}).strict();

export const authProfileResponseSchema = z
  .object({
    user: z.object({
      id: z.string().regex(/^[\da-f]{24}$/i),
      email: z.string().email(),
      displayName: z.string().min(1).max(80),
      createdAt: z.string().datetime(),
    }),
  })
  .strict();

export const authSessionResponseSchema = z
  .object({
    accessToken: z.string().min(1),
    expiresAt: z.string().datetime(),
    user: authProfileResponseSchema.shape.user,
  })
  .strict();

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type PasswordResetRequest = z.infer<typeof passwordResetRequestSchema>;
export type AuthProfile = z.infer<typeof authProfileResponseSchema>['user'];

export const onboardingSteps = [
  'personal',
  'income',
  'expenses',
  'commitments',
  'goals',
] as const;
export const onboardingStatuses = [
  'not_started',
  'in_progress',
  'completed',
] as const;
export const ageRanges = [
  'under_18',
  '18_24',
  '25_34',
  '35_44',
  '45_54',
  '55_64',
  '65_plus',
] as const;
export const employmentStatuses = [
  'employed',
  'self_employed',
  'unemployed',
  'student',
  'retired',
  'homemaker',
  'other',
] as const;
export const paymentFrequencies = [
  'weekly',
  'biweekly',
  'semimonthly',
  'monthly',
  'irregular',
  'none',
] as const;
export const expenseCategories = [
  'housing',
  'food',
  'groceries',
  'transport',
  'utilities',
  'shopping',
  'entertainment',
  'subscriptions',
  'healthcare',
  'other',
] as const;
export const financialGoals = [
  'build_savings',
  'reduce_expenses',
  'reduce_debt',
  'save_for_purchase',
] as const;

export const onboardingStepSchema = z.enum(onboardingSteps);
export const onboardingStatusSchema = z.enum(onboardingStatuses);
export const ageRangeSchema = z.enum(ageRanges);
export const employmentStatusSchema = z.enum(employmentStatuses);
export const paymentFrequencySchema = z.enum(paymentFrequencies);
export const financialGoalSchema = z.enum(financialGoals);

export const amountPaiseSchema = z
  .number()
  .int()
  .safe()
  .nonnegative('Enter a nonnegative amount in paise.');

const optionalAmountPaiseSchema = amountPaiseSchema.optional();
const editableAmountPaiseSchema = amountPaiseSchema.nullable().optional();
const requiredTextSchema = (maximum: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(maximum, `${label} must be ${maximum} characters or fewer.`);
const draftTextSchema = (maximum: number, label: string) =>
  requiredTextSchema(maximum, label).nullable().optional();

export const onboardingPersonalSchema = z
  .object({
    fullName: requiredTextSchema(80, 'Full name'),
    ageRange: ageRangeSchema,
    occupation: requiredTextSchema(100, 'Occupation'),
    employmentStatus: employmentStatusSchema,
  })
  .strict();

export const onboardingIncomeSchema = z
  .object({
    monthlyIncomePaise: amountPaiseSchema,
    source: requiredTextSchema(100, 'Income source'),
    additionalIncomePaise: optionalAmountPaiseSchema,
    paymentFrequency: paymentFrequencySchema,
  })
  .strict();

const expenseAmountFields = {
  housing: optionalAmountPaiseSchema,
  food: optionalAmountPaiseSchema,
  groceries: optionalAmountPaiseSchema,
  transport: optionalAmountPaiseSchema,
  utilities: optionalAmountPaiseSchema,
  shopping: optionalAmountPaiseSchema,
  entertainment: optionalAmountPaiseSchema,
  subscriptions: optionalAmountPaiseSchema,
  healthcare: optionalAmountPaiseSchema,
  other: optionalAmountPaiseSchema,
};

const editableExpenseAmountFields = {
  housing: editableAmountPaiseSchema,
  food: editableAmountPaiseSchema,
  groceries: editableAmountPaiseSchema,
  transport: editableAmountPaiseSchema,
  utilities: editableAmountPaiseSchema,
  shopping: editableAmountPaiseSchema,
  entertainment: editableAmountPaiseSchema,
  subscriptions: editableAmountPaiseSchema,
  healthcare: editableAmountPaiseSchema,
  other: editableAmountPaiseSchema,
};

export const onboardingExpensesSchema = z
  .object(expenseAmountFields)
  .strict();

export const onboardingCommitmentsSchema = z
  .object({
    existingSavingsPaise: optionalAmountPaiseSchema,
    debtPaise: optionalAmountPaiseSchema,
    monthlyRepaymentsPaise: optionalAmountPaiseSchema,
    otherObligations: requiredTextSchema(500, 'Other obligations').optional(),
  })
  .strict();

const editableCommitmentsSchema = z
  .object({
    existingSavingsPaise: editableAmountPaiseSchema,
    debtPaise: editableAmountPaiseSchema,
    monthlyRepaymentsPaise: editableAmountPaiseSchema,
    otherObligations: draftTextSchema(500, 'Other obligations'),
  })
  .strict();

const financialGoalListSchema = z
  .array(financialGoalSchema)
  .max(financialGoals.length)
  .refine((goals) => new Set(goals).size === goals.length, {
    message: 'Choose each goal only once.',
  });

export const onboardingGoalsSchema = financialGoalListSchema.min(
  1,
  'Choose at least one financial goal.',
);

export const onboardingDataSchema = z
  .object({
    personal: onboardingPersonalSchema.partial().optional(),
    income: onboardingIncomeSchema.partial().optional(),
    expenses: onboardingExpensesSchema.optional(),
    commitments: onboardingCommitmentsSchema.optional(),
    goals: financialGoalListSchema.optional(),
  })
  .strict();

const editablePersonalSchema = z
  .object({
    fullName: draftTextSchema(80, 'Full name'),
    ageRange: ageRangeSchema.nullable().optional(),
    occupation: draftTextSchema(100, 'Occupation'),
    employmentStatus: employmentStatusSchema.nullable().optional(),
  })
  .strict();

const editableIncomeSchema = z
  .object({
    monthlyIncomePaise: editableAmountPaiseSchema,
    source: draftTextSchema(100, 'Income source'),
    additionalIncomePaise: editableAmountPaiseSchema,
    paymentFrequency: paymentFrequencySchema.nullable().optional(),
  })
  .strict();

export const onboardingDraftDataSchema = z
  .object({
    personal: editablePersonalSchema.optional(),
    income: editableIncomeSchema.optional(),
    expenses: z.object(editableExpenseAmountFields).strict().optional(),
    commitments: editableCommitmentsSchema.optional(),
    goals: financialGoalListSchema.optional(),
  })
  .strict();

export const onboardingCompletionSchema = z
  .object({
    personal: onboardingPersonalSchema,
    income: onboardingIncomeSchema,
    expenses: onboardingExpensesSchema.optional(),
    commitments: onboardingCommitmentsSchema.optional(),
    goals: onboardingGoalsSchema,
  })
  .strict();

export const onboardingProgressRequestSchema = z
  .object({
    currentStep: onboardingStepSchema,
    data: onboardingDraftDataSchema.default({}),
    complete: z.boolean().default(false),
  })
  .strict();

const onboardingResponseSchema = z
  .object({
    status: onboardingStatusSchema,
    currentStep: onboardingStepSchema,
    data: onboardingDataSchema,
    completedAt: z.string().datetime().nullable(),
  })
  .strict();

export const profileResponseSchema = z
  .object({
    profile: z
      .object({
        id: z.string().regex(/^[\da-f]{24}$/i),
        email: z.string().email(),
        displayName: z.string().min(1).max(80),
        onboarding: onboardingResponseSchema,
      })
      .strict(),
  })
  .strict();

export const profilePatchSchema = z
  .object({
    displayName: requiredTextSchema(80, 'Full name'),
  })
  .strict();

export type OnboardingStep = z.infer<typeof onboardingStepSchema>;
export type OnboardingStatus = z.infer<typeof onboardingStatusSchema>;
export type FinancialGoal = z.infer<typeof financialGoalSchema>;
export type OnboardingData = z.infer<typeof onboardingDataSchema>;
export type OnboardingDraftData = z.infer<typeof onboardingDraftDataSchema>;
export type OnboardingCompletion = z.infer<typeof onboardingCompletionSchema>;
export type OnboardingProgressRequest = z.infer<
  typeof onboardingProgressRequestSchema
>;
export type ProfileResponse = z.infer<typeof profileResponseSchema>['profile'];
export type ProfilePatch = z.infer<typeof profilePatchSchema>;

export const transactionKinds = ['income', 'expense'] as const;
export const transactionKindSchema = z.enum(transactionKinds);

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);
const positiveAmountPaiseSchema = z
  .number()
  .int()
  .safe()
  .positive('Transaction amount must be greater than zero paise.');
const transactionDateTimeSchema = z.string().datetime();
const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a calendar date in YYYY-MM-DD format.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, 'Enter a valid calendar date.');

const transactionDescriptionSchema = z.string().trim().max(500);

export const categoryResponseSchema = z
  .object({
    id: objectIdSchema,
    name: z.string().min(1).max(50),
    kind: transactionKindSchema,
    color: z.string().regex(/^#[\da-fA-F]{6}$/).optional(),
  })
  .strict();

export const categoryListResponseSchema = z
  .object({ categories: z.array(categoryResponseSchema) })
  .strict();

export const transactionCreateSchema = z
  .object({
    categoryId: objectIdSchema,
    kind: transactionKindSchema,
    amountPaise: positiveAmountPaiseSchema,
    transactionDate: transactionDateTimeSchema,
    description: transactionDescriptionSchema.optional().default(''),
  })
  .strict();

export const transactionPatchSchema = z
  .object({
    categoryId: objectIdSchema.optional(),
    kind: transactionKindSchema.optional(),
    amountPaise: positiveAmountPaiseSchema.optional(),
    transactionDate: transactionDateTimeSchema.optional(),
    description: transactionDescriptionSchema.optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Provide at least one transaction field to update.',
  });

export const transactionListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    kind: transactionKindSchema.optional(),
    categoryId: objectIdSchema.optional(),
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict()
  .refine(
    ({ from, to }) => !from || !to || from <= to,
    { message: 'The start date must not be after the end date.' },
  );

export const transactionResponseSchema = z
  .object({
    id: objectIdSchema,
    categoryId: objectIdSchema,
    categoryName: z.string().min(1).max(50),
    categoryColor: z.string().regex(/^#[\da-fA-F]{6}$/).optional(),
    kind: transactionKindSchema,
    amountPaise: positiveAmountPaiseSchema,
    transactionDate: transactionDateTimeSchema,
    description: transactionDescriptionSchema,
  })
  .strict();

export const transactionListResponseSchema = z
  .object({
    transactions: z.array(transactionResponseSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
  })
  .strict();

export type TransactionKind = z.infer<typeof transactionKindSchema>;
export type CategoryResponse = z.infer<typeof categoryResponseSchema>;
export type TransactionCreate = z.infer<typeof transactionCreateSchema>;
export type TransactionPatch = z.infer<typeof transactionPatchSchema>;
export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>;
export type TransactionResponse = z.infer<typeof transactionResponseSchema>;
export type TransactionListResponse = z.infer<
  typeof transactionListResponseSchema
>;

export const dashboardMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month in YYYY-MM format.')
  .refine((value) => Number(value.slice(0, 4)) > 0, 'Enter a valid month.');

export const dashboardQuerySchema = z
  .object({ month: dashboardMonthSchema.optional() })
  .strict();

const dashboardPaiseSchema = z.number().int().safe();
const dashboardNonnegativePaiseSchema = dashboardPaiseSchema.nonnegative();
const percentageSchema = z.number().finite().nonnegative();

export const budgetCreateSchema = z
  .object({
    categoryId: objectIdSchema,
    month: dashboardMonthSchema,
    limitPaise: positiveAmountPaiseSchema,
  })
  .strict();

export const budgetPatchSchema = z
  .object({
    categoryId: objectIdSchema.optional(),
    month: dashboardMonthSchema.optional(),
    limitPaise: positiveAmountPaiseSchema.optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Provide at least one budget field to update.',
  });

export const budgetResponseSchema = z
  .object({
    id: objectIdSchema,
    categoryId: objectIdSchema,
    categoryName: z.string().min(1).max(50),
    categoryColor: z.string().regex(/^#[\da-fA-F]{6}$/).optional(),
    month: dashboardMonthSchema,
    spentPaise: dashboardNonnegativePaiseSchema,
    limitPaise: positiveAmountPaiseSchema,
    remainingPaise: dashboardPaiseSchema,
    overspentPaise: dashboardNonnegativePaiseSchema,
    isOverspent: z.boolean(),
    progressPercent: percentageSchema,
  })
  .strict();

export const budgetListResponseSchema = z
  .object({
    month: dashboardMonthSchema,
    budgets: z.array(budgetResponseSchema),
  })
  .strict();

export const dashboardSummarySchema = z
  .object({
    month: dashboardMonthSchema,
    incomePaise: dashboardNonnegativePaiseSchema,
    expensesPaise: dashboardNonnegativePaiseSchema,
    netCashFlowPaise: dashboardPaiseSchema,
    recordedTransactionCount: z.number().int().nonnegative().safe(),
    availableBalancePaise: z.null(),
    safeToSpendPaise: z.null(),
    safeToSpendReason: z.string().min(1).max(500),
  })
  .strict();

export const dashboardExpenseCategorySchema = z
  .object({
    categoryId: objectIdSchema,
    categoryName: z.string().min(1).max(50),
    color: z.string().regex(/^#[\da-fA-F]{6}$/).optional(),
    amountPaise: positiveAmountPaiseSchema,
    sharePercent: z.number().finite().min(0).max(100),
  })
  .strict();

export const savingsGoalResponseSchema = z
  .object({
    id: objectIdSchema,
    name: z.string().min(1).max(100),
    targetPaise: positiveAmountPaiseSchema,
    targetDate: transactionDateTimeSchema.optional(),
    status: z.enum(['active', 'paused', 'completed']),
    savedPaise: dashboardNonnegativePaiseSchema,
    progressPercent: percentageSchema,
  })
  .strict();

export const savingsGoalCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    targetPaise: positiveAmountPaiseSchema,
    targetDate: calendarDateSchema.optional(),
  })
  .strict();

export const savingsGoalPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    targetPaise: positiveAmountPaiseSchema.optional(),
    targetDate: calendarDateSchema.nullable().optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Provide at least one savings goal field to update.',
  });

export const savingsGoalContributionSchema = z
  .object({ amountPaise: positiveAmountPaiseSchema })
  .strict();

export const savingsGoalListResponseSchema = z
  .object({ goals: z.array(savingsGoalResponseSchema) })
  .strict();

export const savingsGoalContributionResponseSchema = z
  .object({
    goal: savingsGoalResponseSchema,
    milestonesReached: z.array(
      z.union([
        z.literal(25),
        z.literal(50),
        z.literal(75),
        z.literal(100),
      ]),
    ),
  })
  .strict();

export const dashboardBudgetProgressSchema = budgetResponseSchema;
export const dashboardSavingsGoalSchema = savingsGoalResponseSchema;

export const dashboardInsightSchema = z
  .object({
    kind: z.enum([
      'no_activity',
      'expenses_exceed_income',
      'income_without_expenses',
      'largest_expense_category',
      'balanced_cashflow',
    ]),
    largestCategoryName: z.string().min(1).max(50).optional(),
  })
  .strict();

export const dashboardResponseSchema = z
  .object({
    summary: dashboardSummarySchema,
    expenseBreakdown: z.array(dashboardExpenseCategorySchema),
    budgetProgress: z.array(dashboardBudgetProgressSchema),
    savingsGoals: z.array(dashboardSavingsGoalSchema),
    recentTransactions: z.array(transactionResponseSchema),
    insight: dashboardInsightSchema,
  })
  .strict();

export const dashboardSummaryResponseSchema = z
  .object({ summary: dashboardSummarySchema })
  .strict();

export const aiChatRequestSchema = z
  .object({
    message: z.string().trim().min(1).max(2000),
    conversationId: objectIdSchema.optional(),
  })
  .strict();

export const aiToolNameSchema = z.enum([
  'getMonthlyIncome',
  'getMonthlyExpenses',
  'getCategorySpending',
  'getRemainingBudget',
  'getSavingsProgress',
  'getRecurringTransactions',
  'simulatePurchase',
  'getLargestExpenses',
  'getBudgetOverview',
]);

export const aiChatMessageSchema = z
  .object({
    id: objectIdSchema,
    role: z.enum(['user', 'assistant']),
    content: z.string().min(1).max(16_000),
    createdAt: transactionDateTimeSchema,
    toolNames: z.array(aiToolNameSchema).optional(),
  })
  .strict();

export const aiConversationSummarySchema = z
  .object({
    id: objectIdSchema,
    title: z.string().min(1).max(120),
    updatedAt: transactionDateTimeSchema,
  })
  .strict();

export const aiConversationListResponseSchema = z
  .object({
    conversations: z.array(aiConversationSummarySchema),
  })
  .strict();

export const aiConversationResponseSchema = z
  .object({
    id: objectIdSchema,
    title: z.string().min(1).max(120),
    updatedAt: transactionDateTimeSchema,
    messages: z.array(aiChatMessageSchema),
  })
  .strict();

export const aiChatResponseSchema = z
  .object({
    conversationId: objectIdSchema,
    title: z.string().min(1).max(120),
    userMessage: aiChatMessageSchema,
    assistantMessage: aiChatMessageSchema,
  })
  .strict();

export const statementStatusSchema = z.enum([
  'uploaded',
  'processing',
  'review_required',
  'completed',
  'failed',
]);

export const statementReviewStatusSchema = z.enum([
  'pending',
  'confirmed',
  'rejected',
  'imported',
]);

export const statementSummarySchema = z
  .object({
    id: objectIdSchema,
    originalFileName: z.string().min(1).max(255),
    mimeType: z.literal('application/pdf'),
    fileSizeBytes: z.number().int().positive().safe(),
    status: statementStatusSchema,
    createdAt: transactionDateTimeSchema,
    errorCode: z.string().min(1).max(80).optional(),
    errorMessage: z.string().min(1).max(300).optional(),
  })
  .strict();

export const statementExtractedTransactionSchema = z
  .object({
    id: objectIdSchema,
    transactionDate: transactionDateTimeSchema,
    amountPaise: positiveAmountPaiseSchema,
    description: z.string().min(1).max(500),
    kind: z.enum(['income', 'expense']),
    categoryId: objectIdSchema.nullable(),
    categoryName: z.string().min(1).max(50).nullable(),
    suggestedCategoryId: objectIdSchema.nullable(),
    suggestedCategoryName: z.string().min(1).max(50).nullable(),
    status: statementReviewStatusSchema,
    possibleDuplicate: z.boolean(),
  })
  .strict();

export const statementListResponseSchema = z
  .object({ statements: z.array(statementSummarySchema) })
  .strict();

export const statementDetailResponseSchema = z
  .object({
    statement: statementSummarySchema,
    transactions: z.array(statementExtractedTransactionSchema),
  })
  .strict();

export const statementReviewPatchSchema = z
  .object({
    transactionDate: transactionDateTimeSchema.optional(),
    amountPaise: positiveAmountPaiseSchema.optional(),
    description: z.string().trim().min(1).max(500).optional(),
    kind: z.enum(['income', 'expense']).optional(),
    categoryId: objectIdSchema.nullable().optional(),
    status: z.enum(['pending', 'confirmed', 'rejected']).optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Provide at least one review field to update.',
  });

export const statementImportResponseSchema = z
  .object({
    statement: statementSummarySchema,
    transactionsImported: z.number().int().nonnegative().safe(),
  })
  .strict();

export const purchaseSimulationRequestSchema = z
  .object({
    amountPaise: positiveAmountPaiseSchema,
    month: dashboardMonthSchema.optional(),
    categoryId: objectIdSchema.optional(),
    goalId: objectIdSchema.optional(),
    availableFundsEstimatePaise: dashboardNonnegativePaiseSchema.optional(),
    plannedGoalContributionPaise: dashboardNonnegativePaiseSchema.default(0),
  })
  .strict()
  .refine(
    ({ goalId, plannedGoalContributionPaise }) =>
      plannedGoalContributionPaise === 0 || goalId !== undefined,
    { message: 'Choose a savings goal for a planned contribution.' },
  );

export const purchaseSimulationResponseSchema = z
  .object({
    month: dashboardMonthSchema,
    amountPaise: positiveAmountPaiseSchema,
    recordedNetCashFlowPaise: dashboardPaiseSchema,
    projectedRecordedNetCashFlowPaise: dashboardPaiseSchema,
    availableFundsEstimate: z
      .object({
        startingPaise: dashboardNonnegativePaiseSchema,
        afterPurchaseAndContributionPaise: dashboardPaiseSchema,
      })
      .strict()
      .nullable(),
    budgetImpact: z
      .object({
        categoryId: objectIdSchema,
        categoryName: z.string().min(1).max(50),
        spentPaise: dashboardNonnegativePaiseSchema,
        limitPaise: positiveAmountPaiseSchema,
        remainingBeforePurchasePaise: dashboardPaiseSchema,
        remainingAfterPurchasePaise: dashboardPaiseSchema,
      })
      .strict()
      .nullable(),
    goalImpact: z
      .object({
        goalId: objectIdSchema,
        goalName: z.string().min(1).max(100),
        savedPaise: dashboardNonnegativePaiseSchema,
        targetPaise: positiveAmountPaiseSchema,
        remainingToTargetBeforePaise: dashboardNonnegativePaiseSchema,
        plannedContributionPaise: dashboardNonnegativePaiseSchema,
        remainingToTargetAfterPaise: dashboardNonnegativePaiseSchema,
      })
      .strict()
      .nullable(),
    assumptions: z.array(z.string().min(1).max(300)).min(1).max(5),
  })
  .strict();

export const recurringTransactionCandidateSchema = z
  .object({
    categoryId: objectIdSchema,
    categoryName: z.string().min(1).max(50),
    description: z.string().min(1).max(500),
    frequency: z.enum(['weekly', 'monthly']),
    occurrenceCount: z.number().int().min(3).safe(),
    typicalAmountPaise: positiveAmountPaiseSchema,
    averageIntervalDays: z.number().finite().positive(),
    firstObservedAt: transactionDateTimeSchema,
    lastObservedAt: transactionDateTimeSchema,
  })
  .strict();

export const recurringTransactionsResponseSchema = z
  .object({
    candidates: z.array(recurringTransactionCandidateSchema).max(20),
    disclaimer: z.string().min(1).max(400),
  })
  .strict();

export const notificationPreferencesSchema = z
  .object({
    localNotificationsEnabled: z.boolean(),
    budgetReminders: z.boolean(),
    savingsReminders: z.boolean(),
    spendingAlerts: z.boolean(),
    monthlySummary: z.boolean(),
  })
  .strict();

export const notificationPreferencesPatchSchema = notificationPreferencesSchema
  .partial()
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Choose at least one notification preference to update.',
  });

export const notificationPreferencesResponseSchema = z
  .object({ preferences: notificationPreferencesSchema })
  .strict();

export type DashboardMonth = z.infer<typeof dashboardMonthSchema>;
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
export type BudgetCreate = z.infer<typeof budgetCreateSchema>;
export type BudgetPatch = z.infer<typeof budgetPatchSchema>;
export type BudgetResponse = z.infer<typeof budgetResponseSchema>;
export type BudgetListResponse = z.infer<typeof budgetListResponseSchema>;
export type SavingsGoalCreate = z.infer<typeof savingsGoalCreateSchema>;
export type SavingsGoalPatch = z.infer<typeof savingsGoalPatchSchema>;
export type SavingsGoalResponse = z.infer<typeof savingsGoalResponseSchema>;
export type SavingsGoalContribution = z.infer<
  typeof savingsGoalContributionSchema
>;
export type SavingsGoalListResponse = z.infer<
  typeof savingsGoalListResponseSchema
>;
export type SavingsGoalContributionResponse = z.infer<
  typeof savingsGoalContributionResponseSchema
>;
export type DashboardExpenseCategory = z.infer<
  typeof dashboardExpenseCategorySchema
>;
export type DashboardBudgetProgress = z.infer<
  typeof dashboardBudgetProgressSchema
>;
export type DashboardSavingsGoal = z.infer<typeof dashboardSavingsGoalSchema>;
export type DashboardInsight = z.infer<typeof dashboardInsightSchema>;
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;
export type AiChatRequest = z.infer<typeof aiChatRequestSchema>;
export type AiToolName = z.infer<typeof aiToolNameSchema>;
export type AiChatMessage = z.infer<typeof aiChatMessageSchema>;
export type AiConversationSummary = z.infer<
  typeof aiConversationSummarySchema
>;
export type AiConversationListResponse = z.infer<
  typeof aiConversationListResponseSchema
>;
export type AiConversationResponse = z.infer<
  typeof aiConversationResponseSchema
>;
export type AiChatResponse = z.infer<typeof aiChatResponseSchema>;
export type StatementStatus = z.infer<typeof statementStatusSchema>;
export type StatementReviewStatus = z.infer<
  typeof statementReviewStatusSchema
>;
export type StatementSummary = z.infer<typeof statementSummarySchema>;
export type StatementExtractedTransaction = z.infer<
  typeof statementExtractedTransactionSchema
>;
export type StatementListResponse = z.infer<
  typeof statementListResponseSchema
>;
export type StatementDetailResponse = z.infer<
  typeof statementDetailResponseSchema
>;
export type StatementReviewPatch = z.infer<
  typeof statementReviewPatchSchema
>;
export type StatementImportResponse = z.infer<
  typeof statementImportResponseSchema
>;
export type PurchaseSimulationRequest = z.infer<
  typeof purchaseSimulationRequestSchema
>;
export type PurchaseSimulationResponse = z.infer<
  typeof purchaseSimulationResponseSchema
>;
export type RecurringTransactionCandidate = z.infer<
  typeof recurringTransactionCandidateSchema
>;
export type RecurringTransactionsResponse = z.infer<
  typeof recurringTransactionsResponseSchema
>;
export type NotificationPreferences = z.infer<
  typeof notificationPreferencesSchema
>;
