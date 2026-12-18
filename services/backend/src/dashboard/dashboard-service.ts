import {
  dashboardResponseSchema,
  dashboardSummaryResponseSchema,
  type DashboardResponse,
  type DashboardSummary,
} from '@nemo/shared';
import type { Types } from 'mongoose';
import { parseMonthRange } from '../financial/month-range.js';
import {
  calculateBudgetProgress,
  calculateDashboardInsight,
  calculateDashboardSummary,
  calculateExpenseBreakdown,
  categoryMap,
  mapRecentTransactions,
  mapSavingsGoals,
} from './dashboard-calculation-service.js';
import type { DashboardRepository } from './dashboard-repository.js';

export interface DashboardService {
  getDashboard(userId: Types.ObjectId, query: unknown): Promise<DashboardResponse>;
  getSummary(userId: Types.ObjectId, query: unknown): Promise<DashboardSummary>;
}

export function createDashboardService(
  repository: DashboardRepository,
): DashboardService {
  return {
    async getSummary(userId, query) {
      const { month, start, end } = parseMonthRange(query);
      const totals = await repository.getMonthlyTotals(userId, start, end);
      return dashboardSummaryResponseSchema.parse({
        summary: calculateDashboardSummary(month, totals),
      }).summary;
    },

    async getDashboard(userId, query) {
      const { month, start, end } = parseMonthRange(query);
      const [totals, budgets, goals, recentTransactions] = await Promise.all([
        repository.getMonthlyTotals(userId, start, end),
        repository.listBudgets(userId, start),
        repository.listSavingsGoals(userId),
        repository.listRecentTransactions(userId, 5),
      ]);
      const referencedCategoryIds = [
        ...totals.expenseCategories.map((entry) => entry.categoryId),
        ...budgets.map((budget) => budget.categoryId),
        ...recentTransactions.map((transaction) => transaction.categoryId),
      ];
      const categories = categoryMap(
        await repository.findCategories(
          userId,
          [...new Set(referencedCategoryIds)],
        ),
      );
      const summary = calculateDashboardSummary(month, totals);
      const expenseBreakdown = calculateExpenseBreakdown(totals, categories);

      return dashboardResponseSchema.parse({
        summary,
        expenseBreakdown,
        budgetProgress: calculateBudgetProgress(
          month,
          budgets,
          totals.expenseCategories,
          categories,
        ),
        savingsGoals: mapSavingsGoals(goals),
        recentTransactions: mapRecentTransactions(
          recentTransactions,
          categories,
        ),
        insight: calculateDashboardInsight(summary, expenseBreakdown),
      });
    },
  };
}
