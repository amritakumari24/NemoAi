import { Types } from 'mongoose';
import {
  categoryListResponseSchema,
  transactionCreateSchema,
  transactionListQuerySchema,
  transactionListResponseSchema,
  transactionPatchSchema,
  transactionResponseSchema,
  type CategoryResponse,
  type TransactionCreate,
  type TransactionKind,
  type TransactionListResponse,
  type TransactionPatch,
  type TransactionResponse,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import type {
  CategoryDocument,
  TransactionDocument,
  TransactionRepository,
} from './transaction-repository.js';
import type { TransactionListFilters } from './transaction-repository.js';

const objectIdSchema = /^[\da-f]{24}$/i;

function transactionNotFound(): AppError {
  return new AppError(
    404,
    'TRANSACTION_NOT_FOUND',
    'The transaction was not found.',
  );
}

function categoryNotFound(): AppError {
  return new AppError(
    404,
    'CATEGORY_NOT_FOUND',
    'Choose a category available for this transaction type.',
  );
}

function categoryIntegrityError(): AppError {
  return new AppError(
    500,
    'TRANSACTION_CATEGORY_UNAVAILABLE',
    'A transaction category could not be loaded.',
  );
}

function toCategoryResponse(category: CategoryDocument): CategoryResponse {
  return {
    id: category._id.toString(),
    name: category.name,
    kind: category.kind,
    ...(category.color ? { color: category.color } : {}),
  };
}

function toTransactionResponse(
  transaction: TransactionDocument,
  category: CategoryDocument,
): TransactionResponse {
  return transactionResponseSchema.parse({
    id: transaction._id.toString(),
    categoryId: transaction.categoryId.toString(),
    categoryName: category.name,
    ...(category.color ? { categoryColor: category.color } : {}),
    kind: transaction.kind,
    amountPaise: transaction.amountPaise,
    transactionDate: transaction.transactionDate.toISOString(),
    description: transaction.description,
  });
}

function nextCalendarDay(date: string): Date {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

function toListFilters(input: unknown): TransactionListFilters {
  const parsed = transactionListQuerySchema.parse(input);
  return {
    page: parsed.page,
    limit: parsed.limit,
    ...(parsed.q ? { q: parsed.q } : {}),
    ...(parsed.kind ? { kind: parsed.kind } : {}),
    ...(parsed.categoryId
      ? { categoryId: new Types.ObjectId(parsed.categoryId) }
      : {}),
    ...(parsed.from ? { from: new Date(`${parsed.from}T00:00:00.000Z`) } : {}),
    ...(parsed.to ? { until: nextCalendarDay(parsed.to) } : {}),
  };
}

function parseTransactionId(id: string): Types.ObjectId {
  if (!objectIdSchema.test(id)) {
    throw new AppError(400, 'INVALID_ID', 'The transaction ID is invalid.');
  }
  return new Types.ObjectId(id);
}

export interface TransactionService {
  listCategories(
    userId: Types.ObjectId,
    kind?: TransactionKind,
  ): Promise<{ categories: CategoryResponse[] }>;
  list(userId: Types.ObjectId, query: unknown): Promise<TransactionListResponse>;
  create(
    userId: Types.ObjectId,
    input: TransactionCreate,
  ): Promise<TransactionResponse>;
  update(
    userId: Types.ObjectId,
    id: string,
    input: TransactionPatch,
  ): Promise<TransactionResponse>;
  remove(userId: Types.ObjectId, id: string): Promise<void>;
}

export function createTransactionService(
  repository: TransactionRepository,
): TransactionService {
  async function getOwnedCategory(
    userId: Types.ObjectId,
    categoryId: string,
    kind: TransactionKind,
  ): Promise<CategoryDocument> {
    const category = await repository.findCategory(
      userId,
      new Types.ObjectId(categoryId),
      kind,
    );
    if (!category) {
      throw categoryNotFound();
    }
    return category;
  }

  return {
    async listCategories(userId, kind) {
      await repository.ensureDefaultCategories(userId);
      const categories = await repository.listCategories(userId, kind);
      return categoryListResponseSchema.parse({
        categories: categories.map(toCategoryResponse),
      });
    },

    async list(userId, query) {
      const filters = toListFilters(query);
      const { transactions, total } = await repository.listTransactions(
        userId,
        filters,
      );
      const categories = await repository.findCategoriesByIds(
        userId,
        transactions.map((transaction) => transaction.categoryId),
      );
      const categoriesById = new Map(
        categories.map((category) => [category._id.toString(), category]),
      );
      const formattedTransactions = transactions.map((transaction) => {
        const category = categoriesById.get(transaction.categoryId.toString());
        if (!category) {
          throw categoryIntegrityError();
        }
        return toTransactionResponse(transaction, category);
      });

      return transactionListResponseSchema.parse({
        transactions: formattedTransactions,
        total,
        page: filters.page,
        limit: filters.limit,
      });
    },

    async create(userId, input) {
      const validatedInput = transactionCreateSchema.parse(input);
      const category = await getOwnedCategory(
        userId,
        validatedInput.categoryId,
        validatedInput.kind,
      );
      const transaction = await repository.createTransaction(
        userId,
        validatedInput,
      );
      return toTransactionResponse(transaction, category);
    },

    async update(userId, id, input) {
      const transactionId = parseTransactionId(id);
      const validatedInput = transactionPatchSchema.parse(input);
      const transaction = await repository.findTransaction(
        userId,
        transactionId,
      );
      if (!transaction) {
        throw transactionNotFound();
      }

      const categoryId =
        validatedInput.categoryId ?? transaction.categoryId.toString();
      const kind = validatedInput.kind ?? transaction.kind;
      const category = await getOwnedCategory(userId, categoryId, kind);

      if (validatedInput.categoryId) {
        transaction.categoryId = new Types.ObjectId(validatedInput.categoryId);
      }
      if (validatedInput.kind) {
        transaction.kind = validatedInput.kind;
      }
      if (validatedInput.amountPaise !== undefined) {
        transaction.amountPaise = validatedInput.amountPaise;
      }
      if (validatedInput.transactionDate) {
        transaction.transactionDate = new Date(validatedInput.transactionDate);
      }
      if (validatedInput.description !== undefined) {
        transaction.description = validatedInput.description;
      }

      const savedTransaction = await repository.saveTransaction(transaction);
      return toTransactionResponse(savedTransaction, category);
    },

    async remove(userId, id) {
      const transaction = await repository.findTransaction(
        userId,
        parseTransactionId(id),
      );
      if (!transaction) {
        throw transactionNotFound();
      }
      await repository.deleteTransaction(transaction);
    },
  };
}
