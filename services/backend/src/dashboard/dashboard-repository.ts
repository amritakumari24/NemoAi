import { Types } from 'mongoose';
import type { TransactionKind } from '@nemo/shared';
import { BudgetModel } from '../models/budget.model.js';
import { CategoryModel } from '../models/category.model.js';
import { SavingsGoalModel } from '../models/savings-goal.model.js';
import { TransactionModel } from '../models/transaction.model.js';

export interface MonthlyCategorySpend {
  categoryId: string;
  amountPaise: string;
}

export interface MonthlyDashboardTotals {
  incomePaise: string;
  expensesPaise: string;
  recordedTransactionCount: number;
  expenseCategories: MonthlyCategorySpend[];
}

export interface DashboardCategoryRecord {
  id: string;
  name: string;
  kind: TransactionKind;
  color?: string;
}

export interface DashboardBudgetRecord {
  id: string;
  categoryId: string;
  limitPaise: number;
}

export interface DashboardSavingsGoalRecord {
  id: string;
  name: string;
  targetPaise: number;
  savedPaise: number;
  targetDate?: string;
  status: 'active' | 'paused' | 'completed';
}

export interface DashboardTransactionRecord {
  id: string;
  categoryId: string;
  kind: TransactionKind;
  amountPaise: number;
  transactionDate: string;
  description: string;
}

export interface DashboardRepository {
  getMonthlyTotals(
    userId: Types.ObjectId,
    start: Date,
    end: Date,
  ): Promise<MonthlyDashboardTotals>;
  listBudgets(
    userId: Types.ObjectId,
    periodStart: Date,
  ): Promise<DashboardBudgetRecord[]>;
  listSavingsGoals(userId: Types.ObjectId): Promise<DashboardSavingsGoalRecord[]>;
  listRecentTransactions(
    userId: Types.ObjectId,
    limit: number,
  ): Promise<DashboardTransactionRecord[]>;
  findCategories(
    userId: Types.ObjectId,
    categoryIds: string[],
  ): Promise<DashboardCategoryRecord[]>;
}

interface RawKindTotal {
  _id: 'income' | 'expense';
  totalPaise: Types.Decimal128;
  count: number;
}

interface RawCategoryTotal {
  _id: Types.ObjectId;
  totalPaise: Types.Decimal128;
}

interface RawMonthlyFacet {
  byKind: RawKindTotal[];
  expenseCategories: RawCategoryTotal[];
}

function decimalInteger(value: Types.Decimal128): string {
  const result = value.toString();
  const match = /^(\d+)(?:\.0+)?$/.exec(result);
  if (!match?.[1]) {
    throw new Error('MongoDB returned a non-integer paise aggregate.');
  }
  return match[1];
}

export const mongoDashboardRepository: DashboardRepository = {
  async getMonthlyTotals(userId, start, end) {
    const [monthly] = await TransactionModel.aggregate<RawMonthlyFacet>([
      {
        $match: {
          userId,
          transactionDate: { $gte: start, $lt: end },
        },
      },
      {
        $facet: {
          byKind: [
            {
              $group: {
                _id: '$kind',
                totalPaise: {
                  $sum: { $toDecimal: '$amountPaise' },
                },
                count: { $sum: 1 },
              },
            },
          ],
          expenseCategories: [
            { $match: { kind: 'expense' } },
            {
              $group: {
                _id: '$categoryId',
                totalPaise: {
                  $sum: { $toDecimal: '$amountPaise' },
                },
              },
            },
            { $sort: { totalPaise: -1, _id: 1 } },
          ],
        },
      },
    ]).exec();

    if (!monthly) {
      throw new Error('MongoDB did not return the dashboard aggregation result.');
    }

    const income = monthly.byKind.find((entry) => entry._id === 'income');
    const expenses = monthly.byKind.find((entry) => entry._id === 'expense');
    return {
      incomePaise: income ? decimalInteger(income.totalPaise) : '0',
      expensesPaise: expenses ? decimalInteger(expenses.totalPaise) : '0',
      recordedTransactionCount: monthly.byKind.reduce(
        (count, entry) => count + entry.count,
        0,
      ),
      expenseCategories: monthly.expenseCategories.map((entry) => ({
        categoryId: entry._id.toString(),
        amountPaise: decimalInteger(entry.totalPaise),
      })),
    };
  },

  async listBudgets(userId, periodStart) {
    const budgets = await BudgetModel.find({ userId, periodStart })
      .sort({ categoryId: 1 })
      .exec();
    return budgets.map((budget) => ({
      id: budget._id.toString(),
      categoryId: budget.categoryId.toString(),
      limitPaise: budget.limitPaise,
    }));
  },

  async listSavingsGoals(userId) {
    const goals = await SavingsGoalModel.find({ userId })
      .sort({ status: 1, targetDate: 1, _id: 1 })
      .exec();
    return goals.map((goal) => ({
      id: goal._id.toString(),
      name: goal.name,
      targetPaise: goal.targetPaise,
      savedPaise: goal.savedPaise ?? 0,
      ...(goal.targetDate
        ? { targetDate: goal.targetDate.toISOString() }
        : {}),
      status: goal.status,
    }));
  },

  async listRecentTransactions(userId, limit) {
    const transactions = await TransactionModel.find({ userId })
      .sort({ transactionDate: -1, _id: -1 })
      .limit(limit)
      .exec();
    return transactions.map((transaction) => ({
      id: transaction._id.toString(),
      categoryId: transaction.categoryId.toString(),
      kind: transaction.kind,
      amountPaise: transaction.amountPaise,
      transactionDate: transaction.transactionDate.toISOString(),
      description: transaction.description,
    }));
  },

  async findCategories(userId, categoryIds) {
    if (categoryIds.length === 0) {
      return [];
    }
    const categories = await CategoryModel.find({
      userId,
      _id: {
        $in: categoryIds.map((categoryId) => new Types.ObjectId(categoryId)),
      },
    })
      .select({ name: 1, kind: 1, color: 1 })
      .exec();
    return categories.map((category) => ({
      id: category._id.toString(),
      name: category.name,
      kind: category.kind,
      ...(category.color ? { color: category.color } : {}),
    }));
  },
};
