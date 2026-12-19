import {
  Types,
  type HydratedDocument,
} from 'mongoose';
import type {
  TransactionCreate,
  TransactionKind,
} from '@nemo/shared';
import { defaultCategories } from '../categories/default-categories.js';
import { CategoryModel, type CategoryFields } from '../models/category.model.js';
import {
  TransactionModel,
  type TransactionFields,
} from '../models/transaction.model.js';

export type CategoryDocument = HydratedDocument<CategoryFields>;
export type TransactionDocument = HydratedDocument<TransactionFields>;

export interface TransactionListFilters {
  q?: string;
  kind?: TransactionKind;
  categoryId?: Types.ObjectId;
  from?: Date;
  until?: Date;
  page: number;
  limit: number;
}

export interface TransactionRepository {
  ensureDefaultCategories(userId: Types.ObjectId): Promise<void>;
  listCategories(
    userId: Types.ObjectId,
    kind?: TransactionKind,
  ): Promise<CategoryDocument[]>;
  findCategory(
    userId: Types.ObjectId,
    categoryId: Types.ObjectId,
    kind: TransactionKind,
  ): Promise<CategoryDocument | null>;
  findCategoriesByIds(
    userId: Types.ObjectId,
    categoryIds: Types.ObjectId[],
  ): Promise<CategoryDocument[]>;
  listTransactions(
    userId: Types.ObjectId,
    filters: TransactionListFilters,
  ): Promise<{ transactions: TransactionDocument[]; total: number }>;
  listTransactionHistory(
    userId: Types.ObjectId,
    from: Date,
    until: Date,
    limit: number,
  ): Promise<TransactionDocument[]>;
  findTransaction(
    userId: Types.ObjectId,
    transactionId: Types.ObjectId,
  ): Promise<TransactionDocument | null>;
  createTransaction(
    userId: Types.ObjectId,
    input: TransactionCreate,
  ): Promise<TransactionDocument>;
  saveTransaction(
    transaction: TransactionDocument,
  ): Promise<TransactionDocument>;
  deleteTransaction(transaction: TransactionDocument): Promise<void>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const mongoTransactionRepository: TransactionRepository = {
  async ensureDefaultCategories(userId) {
    await Promise.all(
      defaultCategories.map(({ name, kind }) =>
        CategoryModel.updateOne(
          { userId, name, kind },
          { $setOnInsert: { userId, name, kind } },
          { upsert: true, runValidators: true },
        ).exec(),
      ),
    );
  },

  listCategories(userId, kind) {
    return CategoryModel.find({
      userId,
      isArchived: false,
      ...(kind ? { kind } : {}),
    })
      .sort({ kind: 1, name: 1 })
      .exec();
  },

  findCategory(userId, categoryId, kind) {
    return CategoryModel.findOne({
      _id: categoryId,
      userId,
      kind,
      isArchived: false,
    }).exec();
  },

  findCategoriesByIds(userId, categoryIds) {
    if (categoryIds.length === 0) {
      return Promise.resolve([]);
    }
    return CategoryModel.find({ userId, _id: { $in: categoryIds } }).exec();
  },

  async listTransactions(userId, filters) {
    const query = {
      userId,
      ...(filters.kind ? { kind: filters.kind } : {}),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.from || filters.until
        ? {
            transactionDate: {
        ...(filters.from ? { $gte: filters.from } : {}),
        ...(filters.until ? { $lt: filters.until } : {}),
            },
          }
        : {}),
      ...(filters.q
        ? {
            description: {
              $regex: escapeRegex(filters.q),
              $options: 'i',
            },
          }
        : {}),
    };

    const [transactions, total] = await Promise.all([
      TransactionModel.find(query)
        .sort({ transactionDate: -1, _id: -1 })
        .skip((filters.page - 1) * filters.limit)
        .limit(filters.limit)
        .exec(),
      TransactionModel.countDocuments(query).exec(),
    ]);
    return { transactions, total };
  },

  listTransactionHistory(userId, from, until, limit) {
    return TransactionModel.find({
      userId,
      transactionDate: { $gte: from, $lt: until },
    })
      .sort({ transactionDate: -1, _id: -1 })
      .limit(limit)
      .exec();
  },

  findTransaction(userId, transactionId) {
    return TransactionModel.findOne({
      _id: transactionId,
      userId,
    }).exec();
  },

  createTransaction(userId, input) {
    return new TransactionModel({
      userId,
      categoryId: new Types.ObjectId(input.categoryId),
      kind: input.kind,
      amountPaise: input.amountPaise,
      transactionDate: new Date(input.transactionDate),
      description: input.description,
    }).save();
  },

  saveTransaction: (transaction) => transaction.save(),

  async deleteTransaction(transaction) {
    await transaction.deleteOne();
  },
};
