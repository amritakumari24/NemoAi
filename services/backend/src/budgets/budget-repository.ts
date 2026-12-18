import { Types, type HydratedDocument } from 'mongoose';
import type { BudgetCreate } from '@nemo/shared';
import type { CategoryFields } from '../models/category.model.js';
import {
  BudgetModel,
  type BudgetFields,
} from '../models/budget.model.js';
import { CategoryModel } from '../models/category.model.js';

export type BudgetDocument = HydratedDocument<BudgetFields>;
export type BudgetCategoryDocument = HydratedDocument<CategoryFields>;

export interface BudgetRepository {
  findExpenseCategory(
    userId: Types.ObjectId,
    categoryId: Types.ObjectId,
  ): Promise<BudgetCategoryDocument | null>;
  findBudget(
    userId: Types.ObjectId,
    budgetId: Types.ObjectId,
  ): Promise<BudgetDocument | null>;
  createBudget(
    userId: Types.ObjectId,
    input: BudgetCreate,
    periodStart: Date,
  ): Promise<BudgetDocument>;
  saveBudget(budget: BudgetDocument): Promise<BudgetDocument>;
  deleteBudget(budget: BudgetDocument): Promise<void>;
}

export const mongoBudgetRepository: BudgetRepository = {
  findExpenseCategory(userId, categoryId) {
    return CategoryModel.findOne({
      _id: categoryId,
      userId,
      kind: 'expense',
      isArchived: false,
    }).exec();
  },

  findBudget(userId, budgetId) {
    return BudgetModel.findOne({ _id: budgetId, userId }).exec();
  },

  createBudget(userId, input, periodStart) {
    return new BudgetModel({
      userId,
      categoryId: new Types.ObjectId(input.categoryId),
      periodStart,
      limitPaise: input.limitPaise,
    }).save();
  },

  saveBudget: (budget) => budget.save(),

  async deleteBudget(budget) {
    await budget.deleteOne();
  },
};
