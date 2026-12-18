import { Types } from 'mongoose';
import {
  budgetCreateSchema,
  budgetListResponseSchema,
  budgetPatchSchema,
  budgetResponseSchema,
  type BudgetListResponse,
  type BudgetResponse,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import { calculateBudgetProgress } from '../financial/budget-calculation-service.js';
import { monthRange, parseMonthRange } from '../financial/month-range.js';
import type { DashboardRepository } from '../dashboard/dashboard-repository.js';
import type { BudgetRepository } from './budget-repository.js';

const objectIdPattern = /^[\da-f]{24}$/i;

function parseBudgetId(id: string): Types.ObjectId {
  if (!objectIdPattern.test(id)) {
    throw new AppError(400, 'INVALID_ID', 'The budget ID is invalid.');
  }
  return new Types.ObjectId(id);
}

function categoryNotFound(): AppError {
  return new AppError(
    404,
    'CATEGORY_NOT_FOUND',
    'Choose an active expense category for this budget.',
  );
}

function budgetNotFound(): AppError {
  return new AppError(404, 'BUDGET_NOT_FOUND', 'The budget was not found.');
}

export interface BudgetService {
  list(userId: Types.ObjectId, query: unknown): Promise<BudgetListResponse>;
  create(userId: Types.ObjectId, input: unknown): Promise<BudgetResponse>;
  update(
    userId: Types.ObjectId,
    id: string,
    input: unknown,
  ): Promise<BudgetResponse>;
  remove(userId: Types.ObjectId, id: string): Promise<void>;
}

export function createBudgetService(
  repository: BudgetRepository,
  dashboardRepository: DashboardRepository,
): BudgetService {
  async function getBudgetResponse(
    userId: Types.ObjectId,
    month: string,
    id: string,
  ): Promise<BudgetResponse> {
    const result = await list(userId, { month });
    const budget = result.budgets.find((entry) => entry.id === id);
    if (!budget) {
      throw budgetNotFound();
    }
    return budget;
  }

  async function list(
    userId: Types.ObjectId,
    query: unknown,
  ): Promise<BudgetListResponse> {
    const range = parseMonthRange(query);
    const [budgets, totals] = await Promise.all([
      dashboardRepository.listBudgets(userId, range.start),
      dashboardRepository.getMonthlyTotals(userId, range.start, range.end),
    ]);
    const categoryIds = [
      ...budgets.map((budget) => budget.categoryId),
      ...totals.expenseCategories.map((entry) => entry.categoryId),
    ];
    const categories = await dashboardRepository.findCategories(
      userId,
      [...new Set(categoryIds)],
    );
    const budgetProgress = calculateBudgetProgress(
      range.month,
      budgets,
      totals.expenseCategories,
      new Map(categories.map((category) => [category.id, category])),
    );
    return budgetListResponseSchema.parse({
      month: range.month,
      budgets: budgetProgress,
    });
  }

  return {
    list,

    async create(userId, input) {
      const validated = budgetCreateSchema.parse(input);
      const category = await repository.findExpenseCategory(
        userId,
        new Types.ObjectId(validated.categoryId),
      );
      if (!category) {
        throw categoryNotFound();
      }
      const range = monthRange(validated.month);
      const budget = await repository.createBudget(
        userId,
        validated,
        range.start,
      );
      return budgetResponseSchema.parse(
        await getBudgetResponse(userId, validated.month, budget._id.toString()),
      );
    },

    async update(userId, id, input) {
      const budget = await repository.findBudget(userId, parseBudgetId(id));
      if (!budget) {
        throw budgetNotFound();
      }
      const validated = budgetPatchSchema.parse(input);
      const categoryId =
        validated.categoryId ?? budget.categoryId.toString();
      if (validated.categoryId) {
        const category = await repository.findExpenseCategory(
          userId,
          new Types.ObjectId(categoryId),
        );
        if (!category) {
          throw categoryNotFound();
        }
        budget.categoryId = category._id;
      }
      const month = validated.month ?? budget.periodStart.toISOString().slice(0, 7);
      if (validated.month) {
        budget.periodStart = monthRange(validated.month).start;
      }
      if (validated.limitPaise !== undefined) {
        budget.limitPaise = validated.limitPaise;
      }
      await repository.saveBudget(budget);
      return budgetResponseSchema.parse(
        await getBudgetResponse(userId, month, budget._id.toString()),
      );
    },

    async remove(userId, id) {
      const budget = await repository.findBudget(userId, parseBudgetId(id));
      if (!budget) {
        throw budgetNotFound();
      }
      await repository.deleteBudget(budget);
    },
  };
}
