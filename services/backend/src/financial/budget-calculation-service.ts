import type {
  BudgetResponse,
  DashboardMonth,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import type { DashboardBudgetRecord } from '../dashboard/dashboard-repository.js';

export interface BudgetSpendRecord {
  categoryId: string;
  amountPaise: string;
}

export interface BudgetCategoryRecord {
  id: string;
  name: string;
  color?: string;
}

const maximumSafePaise = BigInt(Number.MAX_SAFE_INTEGER);

function safePaiseNumber(value: bigint): number {
  if (value > maximumSafePaise || value < -maximumSafePaise) {
    throw new AppError(
      500,
      'BUDGET_TOTAL_OVERFLOW',
      'A budget total exceeds the supported integer-paise range.',
    );
  }
  return Number(value);
}

export function calculateBudgetProgress(
  month: DashboardMonth,
  budgets: DashboardBudgetRecord[],
  expenseCategories: BudgetSpendRecord[],
  categories: Map<string, BudgetCategoryRecord>,
): BudgetResponse[] {
  const spentByCategory = new Map(
    expenseCategories.map((entry) => {
      if (!/^\d+$/.test(entry.amountPaise)) {
        throw new AppError(
          500,
          'BUDGET_DATA_INVALID',
          'A category spending total could not be calculated.',
        );
      }
      const amount = BigInt(entry.amountPaise);
      if (amount > maximumSafePaise) {
        throw new AppError(
          500,
          'BUDGET_TOTAL_OVERFLOW',
          'A category spending total exceeds the supported integer-paise range.',
        );
      }
      return [entry.categoryId, amount] as const;
    }),
  );

  return budgets.map((budget) => {
    const category = categories.get(budget.categoryId);
    if (!category) {
      throw new AppError(
        500,
        'BUDGET_CATEGORY_UNAVAILABLE',
        'A budget category could not be loaded.',
      );
    }
    if (!Number.isSafeInteger(budget.limitPaise) || budget.limitPaise < 1) {
      throw new AppError(
        500,
        'BUDGET_LIMIT_INVALID',
        'A budget limit is outside the supported integer-paise range.',
      );
    }
    const spentPaise = spentByCategory.get(budget.categoryId) ?? 0n;
    const limitPaise = BigInt(budget.limitPaise);
    const remainingPaise = limitPaise - spentPaise;
    const overspentPaise = spentPaise > limitPaise
      ? spentPaise - limitPaise
      : 0n;
    const progressBasisPoints = (spentPaise * 10000n) / limitPaise;

    return {
      id: budget.id,
      categoryId: budget.categoryId,
      categoryName: category.name,
      ...(category.color ? { categoryColor: category.color } : {}),
      month,
      spentPaise: safePaiseNumber(spentPaise),
      limitPaise: budget.limitPaise,
      remainingPaise: safePaiseNumber(remainingPaise),
      overspentPaise: safePaiseNumber(overspentPaise),
      isOverspent: spentPaise > limitPaise,
      progressPercent: Number(progressBasisPoints) / 100,
    };
  });
}
