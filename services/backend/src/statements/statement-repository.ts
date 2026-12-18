import { Types, type HydratedDocument } from 'mongoose';
import { defaultCategories } from '../categories/default-categories.js';
import { AppError } from '../errors/app-error.js';
import { CategoryModel, type CategoryFields } from '../models/category.model.js';
import { StatementModel, type StatementFields } from '../models/statement.model.js';
import {
  StatementExtractedTransactionModel,
  type StatementExtractedTransactionFields,
} from '../models/statement-extracted-transaction.model.js';
import { TransactionModel } from '../models/transaction.model.js';
import type { ExtractedStatementTransaction } from './statement-processor.js';

export type StatementDocument = HydratedDocument<StatementFields>;
export type StatementExtractedTransactionDocument =
  HydratedDocument<StatementExtractedTransactionFields>;
export type StatementCategoryDocument = HydratedDocument<CategoryFields>;

export type NewStatementExtractedTransaction = Omit<
  StatementExtractedTransactionFields,
  | 'userId'
  | 'statementId'
  | 'createdAt'
  | 'updatedAt'
  | 'importedTransactionId'
>;

export function statementTransactionFingerprint(
  transaction: ExtractedStatementTransaction,
): string {
  return [
    transaction.transactionDate.toISOString().slice(0, 10),
    transaction.kind,
    transaction.amountPaise,
    transaction.description.trim().toLocaleLowerCase(),
  ].join('|');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface StatementRepository {
  ensureDefaultCategories(userId: Types.ObjectId): Promise<void>;
  listCategories(userId: Types.ObjectId): Promise<StatementCategoryDocument[]>;
  createStatement(
    userId: Types.ObjectId,
    id: Types.ObjectId,
    values: Pick<
      StatementFields,
      | 'originalFileName'
      | 'storageObjectKey'
      | 'mimeType'
      | 'fileSizeBytes'
      | 'sha256'
      | 'status'
    >,
  ): Promise<StatementDocument>;
  findStatement(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
  ): Promise<StatementDocument | null>;
  findStatementByHash(
    userId: Types.ObjectId,
    sha256: string,
  ): Promise<StatementDocument | null>;
  listStatements(userId: Types.ObjectId): Promise<StatementDocument[]>;
  saveStatement(statement: StatementDocument): Promise<StatementDocument>;
  createExtractedTransactions(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
    transactions: NewStatementExtractedTransaction[],
  ): Promise<StatementExtractedTransactionDocument[]>;
  listExtractedTransactions(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
  ): Promise<StatementExtractedTransactionDocument[]>;
  findExtractedTransaction(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
    extractedTransactionId: Types.ObjectId,
  ): Promise<StatementExtractedTransactionDocument | null>;
  saveExtractedTransaction(
    transaction: StatementExtractedTransactionDocument,
  ): Promise<StatementExtractedTransactionDocument>;
  findPotentialDuplicateFingerprints(
    userId: Types.ObjectId,
    transactions: ExtractedStatementTransaction[],
  ): Promise<Set<string>>;
  findImportedTransaction(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
    extractedTransactionId: Types.ObjectId,
  ): Promise<Types.ObjectId | null>;
  createTransactionFromExtracted(
    transaction: StatementExtractedTransactionDocument,
  ): Promise<Types.ObjectId>;
}

export const mongoStatementRepository: StatementRepository = {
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

  listCategories(userId) {
    return CategoryModel.find({ userId, isArchived: false })
      .sort({ kind: 1, name: 1 })
      .exec();
  },

  createStatement(userId, id, values) {
    return new StatementModel({ _id: id, userId, ...values }).save();
  },

  findStatement(userId, statementId) {
    return StatementModel.findOne({ _id: statementId, userId }).exec();
  },

  findStatementByHash(userId, sha256) {
    return StatementModel.findOne({ userId, sha256 }).exec();
  },

  listStatements(userId) {
    return StatementModel.find({ userId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(50)
      .exec();
  },

  saveStatement: (statement) => statement.save(),

  createExtractedTransactions(userId, statementId, transactions) {
    if (!transactions.length) {
      return Promise.resolve([]);
    }
    return StatementExtractedTransactionModel.insertMany(
      transactions.map((transaction) => ({
        ...transaction,
        userId,
        statementId,
      })),
      { ordered: true },
    );
  },

  listExtractedTransactions(userId, statementId) {
    return StatementExtractedTransactionModel.find({ userId, statementId })
      .sort({ transactionDate: 1, _id: 1 })
      .limit(2000)
      .exec();
  },

  findExtractedTransaction(userId, statementId, extractedTransactionId) {
    return StatementExtractedTransactionModel.findOne({
      _id: extractedTransactionId,
      userId,
      statementId,
    }).exec();
  },

  saveExtractedTransaction: (transaction) => transaction.save(),

  async findPotentialDuplicateFingerprints(userId, transactions) {
    const fingerprintByCandidate = new Map(
      transactions.map((transaction) => [
        statementTransactionFingerprint(transaction),
        transaction,
      ]),
    );
    const candidates = [...fingerprintByCandidate.values()];
    const matches = new Set<string>();

    for (let offset = 0; offset < candidates.length; offset += 100) {
      const batch = candidates.slice(offset, offset + 100);
      const documents = await TransactionModel.find({
        userId,
        $or: batch.map((transaction) => ({
          transactionDate: transaction.transactionDate,
          kind: transaction.kind,
          amountPaise: transaction.amountPaise,
          description: {
            $regex: `^${escapeRegex(transaction.description.trim())}$`,
            $options: 'i',
          },
        })),
      })
        .select({ transactionDate: 1, kind: 1, amountPaise: 1, description: 1 })
        .exec();

      for (const document of documents) {
        matches.add(
          statementTransactionFingerprint({
            transactionDate: document.transactionDate,
            kind: document.kind,
            amountPaise: document.amountPaise,
            description: document.description,
          }),
        );
      }
    }
    return matches;
  },

  async findImportedTransaction(userId, statementId, extractedTransactionId) {
    const transaction = await TransactionModel.findOne({
      userId,
      statementId,
      statementTransactionId: extractedTransactionId,
    })
      .select({ _id: 1 })
      .exec();
    return transaction?._id ?? null;
  },

  async createTransactionFromExtracted(extracted) {
    if (!extracted.categoryId) {
      throw new AppError(
        500,
        'STATEMENT_CATEGORY_MISSING',
        'A confirmed statement transaction has no valid category.',
      );
    }
    const transaction = await new TransactionModel({
      userId: extracted.userId,
      categoryId: extracted.categoryId,
      kind: extracted.kind,
      amountPaise: extracted.amountPaise,
      transactionDate: extracted.transactionDate,
      description: extracted.description,
      statementId: extracted.statementId,
      statementTransactionId: extracted._id,
    }).save();
    return transaction._id;
  },
};
