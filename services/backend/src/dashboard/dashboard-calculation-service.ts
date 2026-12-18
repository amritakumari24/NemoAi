import {
  type DashboardSavingsGoal,
  type DashboardExpenseCategory,
  type DashboardInsight,
  type DashboardSummary,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
export { calculateBudgetProgress } from '../financial/budget-calculation-service.js';
import type {
  DashboardCategoryRecord,
  DashboardSavingsGoalRecord,
  DashboardTransactionRecord,
  MonthlyDashboardTotals,
} from './dashboard-repository.js';

const maximumSafePaise = BigInt(Number.MAX_SAFE_INTEGER);

function parsePaise(value: string): bigint {
  if (!/^\d+$/.test(value)) {
    throw new AppError(
      500,
      'DASHBOARD_DATA_INVALID',
      'A financial total could not be calculated from stored transaction records.',
    );
  }
  return BigInt(value);
}

function safePaiseNumber(value: bigint): number {
  if (value > maximumSafePaise || value < -maximumSafePaise) {
    throw new AppError(
      500,
      'DASHBOARD_TOTAL_OVERFLOW',
      'A financial total exceeds the supported integer-paise range.',
    );
  }
  return Number(value);
}

export function calculateDashboardSummary(
  month: string,
  totals: MonthlyDashboardTotals,
): DashboardSummary {
  const incomePaise = parsePaise(totals.incomePaise);
  const expensesPaise = parsePaise(totals.expensesPaise);
  if (
    incomePaise > maximumSafePaise ||
    expensesPaise > maximumSafePaise ||
    !Number.isSafeInteger(totals.recordedTransactionCount) ||
    totals.recordedTransactionCount < 0
  ) {
    throw new AppError(
      500,
      'DASHBOARD_TOTAL_OVERFLOW',
      'A financial total exceeds the supported integer-paise range.',
    );
  }

  return {
    month,
    incomePaise: Number(incomePaise),
    expensesPaise: Number(expensesPaise),
    netCashFlowPaise: safePaiseNumber(incomePaise - expensesPaise),
    recordedTransactionCount: totals.recordedTransactionCount,
    availableBalancePaise: null,
    safeToSpendPaise: null,
    safeToSpendReason:
      'Unavailable: Nemo has no verified account balance or complete, dated savings and obligation data. Tracked monthly cash flow is not a bank balance.',
  };
}

function categoryForId(
  categories: Map<string, DashboardCategoryRecord>,
  categoryId: string,
): DashboardCategoryRecord {
  const category = categories.get(categoryId);
  if (!category) {
    throw new AppError(
      500,
      'DASHBOARD_CATEGORY_UNAVAILABLE',
      'A transaction category could not be loaded for the dashboard.',
    );
  }
  return category;
}

export function calculateExpenseBreakdown(
  totals: MonthlyDashboardTotals,
  categories: Map<string, DashboardCategoryRecord>,
): DashboardExpenseCategory[] {
  const totalExpenses = parsePaise(totals.expensesPaise);
  let categoryTotal = 0n;
  const breakdown = totals.expenseCategories.map((entry) => {
    const category = categoryForId(categories, entry.categoryId);
    const amountPaise = parsePaise(entry.amountPaise);
    if (amountPaise <= 0n || amountPaise > maximumSafePaise) {
      throw new AppError(
        500,
        'DASHBOARD_TOTAL_OVERFLOW',
        'A category spending total exceeds the supported integer-paise range.',
      );
    }
    categoryTotal += amountPaise;

    const shareBasisPoints =
      totalExpenses > 0n ? (amountPaise * 10000n) / totalExpenses : 0n;
    return {
      categoryId: entry.categoryId,
      categoryName: category.name,
      ...(category.color ? { color: category.color } : {}),
      amountPaise: Number(amountPaise),
      sharePercent: Number(shareBasisPoints) / 100,
    };
  });
  if (categoryTotal !== totalExpenses) {
    throw new AppError(
      500,
      'DASHBOARD_DATA_INCONSISTENT',
      'Category spending totals do not match the recorded expense total.',
    );
  }
  return breakdown.sort((left, right) => {
    if (left.amountPaise === right.amountPaise) {
      return 0;
    }
    return left.amountPaise > right.amountPaise ? -1 : 1;
  });
}

export function mapSavingsGoals(
  goals: DashboardSavingsGoalRecord[],
): DashboardSavingsGoal[] {
  return goals.map((goal) => {
    if (
      !Number.isSafeInteger(goal.targetPaise) ||
      goal.targetPaise <= 0 ||
      !Number.isSafeInteger(goal.savedPaise) ||
      goal.savedPaise < 0
    ) {
      throw new AppError(
        500,
        'SAVINGS_GOAL_DATA_INVALID',
        'A savings goal amount is outside the supported integer-paise range.',
      );
    }
    const progressBasisPoints =
      (BigInt(goal.savedPaise) * 10000n) / BigInt(goal.targetPaise);
    return {
      ...goal,
      savedPaise: goal.savedPaise,
      progressPercent: Number(progressBasisPoints) / 100,
    };
  });
}

export function mapRecentTransactions(
  transactions: DashboardTransactionRecord[],
  categories: Map<string, DashboardCategoryRecord>,
) {
  return transactions.map((transaction) => {
    const category = categoryForId(categories, transaction.categoryId);
    return {
      id: transaction.id,
      categoryId: transaction.categoryId,
      categoryName: category.name,
      ...(category.color ? { categoryColor: category.color } : {}),
      kind: transaction.kind,
      amountPaise: transaction.amountPaise,
      transactionDate: transaction.transactionDate,
      description: transaction.description,
    };
  });
}

export function calculateDashboardInsight(
  summary: DashboardSummary,
  expenseBreakdown: DashboardExpenseCategory[],
): DashboardInsight {
  if (summary.recordedTransactionCount === 0) {
    return { kind: 'no_activity' };
  }
  if (summary.netCashFlowPaise < 0) {
    return { kind: 'expenses_exceed_income' };
  }
  if (expenseBreakdown[0]) {
    return {
      kind: 'largest_expense_category',
      largestCategoryName: expenseBreakdown[0].categoryName,
    };
  }
  if (summary.incomePaise > 0) {
    return { kind: 'income_without_expenses' };
  }
  return { kind: 'balanced_cashflow' };
}

export function categoryMap(
  categories: DashboardCategoryRecord[],
): Map<string, DashboardCategoryRecord> {
  return new Map(categories.map((category) => [category.id, category]));
}
