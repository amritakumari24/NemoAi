import { createHash, randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import {
  statementDetailResponseSchema,
  statementImportResponseSchema,
  statementListResponseSchema,
  statementReviewPatchSchema,
  statementSummarySchema,
  type StatementDetailResponse,
  type StatementImportResponse,
  type StatementListResponse,
  type StatementReviewPatch,
  type StatementSummary,
  type TransactionKind,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import type {
  StatementCategoryDocument,
  StatementDocument,
  StatementExtractedTransactionDocument,
  StatementRepository,
} from './statement-repository.js';
import { statementTransactionFingerprint } from './statement-repository.js';
import type {
  ProcessedStatement,
  StatementProcessor,
} from './statement-processor.js';
import type { StatementStorage } from './statement-storage.js';

export const maximumStatementFileBytes = 10 * 1024 * 1024;
const objectIdPattern = /^[\da-f]{24}$/i;

export interface UploadedStatementFile {
  originalName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

export interface StatementService {
  upload(
    userId: Types.ObjectId,
    file: UploadedStatementFile,
  ): Promise<StatementDetailResponse>;
  list(userId: Types.ObjectId): Promise<StatementListResponse>;
  get(userId: Types.ObjectId, statementId: string): Promise<StatementDetailResponse>;
  reviewTransaction(
    userId: Types.ObjectId,
    statementId: string,
    extractedTransactionId: string,
    input: unknown,
  ): Promise<StatementDetailResponse>;
  importConfirmed(
    userId: Types.ObjectId,
    statementId: string,
  ): Promise<StatementImportResponse>;
}

function invalidId(name: string): AppError {
  return new AppError(400, 'INVALID_ID', `The ${name} is invalid.`);
}

function parseId(value: string, name: string): Types.ObjectId {
  if (!objectIdPattern.test(value)) {
    throw invalidId(name);
  }
  return new Types.ObjectId(value);
}

function statementNotFound(): AppError {
  return new AppError(404, 'STATEMENT_NOT_FOUND', 'The statement was not found.');
}

function sanitizeFileName(name: string): string {
  const basename = name.replace(/\\/g, '/').split('/').at(-1) ?? '';
  const cleaned = Array.from(basename)
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .trim()
    .slice(0, 255);
  if (!cleaned || !cleaned.toLowerCase().endsWith('.pdf')) {
    throw new AppError(
      415,
      'STATEMENT_FILE_TYPE_INVALID',
      'Choose a PDF statement file.',
    );
  }
  return cleaned;
}

function validateUpload(file: UploadedStatementFile): string {
  const originalFileName = sanitizeFileName(file.originalName);
  if (file.mimeType !== 'application/pdf') {
    throw new AppError(
      415,
      'STATEMENT_FILE_TYPE_INVALID',
      'Only PDF statement files are supported.',
    );
  }
  if (
    !Number.isSafeInteger(file.size) ||
    file.size < 1 ||
    file.size > maximumStatementFileBytes ||
    file.buffer.length !== file.size
  ) {
    throw new AppError(
      413,
      'STATEMENT_FILE_SIZE_INVALID',
      'PDF statements must be 10 MiB or smaller.',
    );
  }
  const header = file.buffer.subarray(0, Math.min(file.buffer.length, 1024));
  if (!header.includes(Buffer.from('%PDF-'))) {
    throw new AppError(
      415,
      'STATEMENT_FILE_CONTENT_INVALID',
      'The selected file is not a readable PDF.',
    );
  }
  return originalFileName;
}

function statementSummary(statement: StatementDocument): StatementSummary {
  return statementSummarySchema.parse({
    id: statement._id.toString(),
    originalFileName: statement.originalFileName,
    mimeType: statement.mimeType,
    fileSizeBytes: statement.fileSizeBytes,
    status: statement.status,
    createdAt: statement.createdAt.toISOString(),
    ...(statement.errorCode ? { errorCode: statement.errorCode } : {}),
    ...(statement.errorMessage ? { errorMessage: statement.errorMessage } : {}),
  });
}

function extractedTransactionResponse(
  transaction: StatementExtractedTransactionDocument,
  categories: Map<string, StatementCategoryDocument>,
) {
  const selectedCategory = transaction.categoryId
    ? categories.get(transaction.categoryId.toString())
    : undefined;
  const suggestedCategory = transaction.suggestedCategoryId
    ? categories.get(transaction.suggestedCategoryId.toString())
    : undefined;
  return {
    id: transaction._id.toString(),
    transactionDate: transaction.transactionDate.toISOString(),
    amountPaise: transaction.amountPaise,
    description: transaction.description,
    kind: transaction.kind,
    categoryId: transaction.categoryId?.toString() ?? null,
    categoryName: selectedCategory?.name ?? null,
    suggestedCategoryId: transaction.suggestedCategoryId?.toString() ?? null,
    suggestedCategoryName: suggestedCategory?.name ?? null,
    status: transaction.status,
    possibleDuplicate: transaction.possibleDuplicate,
  };
}

function matchCategory(
  kind: TransactionKind,
  description: string,
  categories: StatementCategoryDocument[],
): StatementCategoryDocument | undefined {
  const normalized = description.toLocaleLowerCase();
  const preferredCategory =
    kind === 'income'
      ? /\b(salary|payroll|wage|stipend)\b/.test(normalized)
        ? 'Salary'
        : 'Other income'
      : /\b(food|restaurant|cafe|coffee|meal|zomato|swiggy)\b/.test(normalized)
        ? 'Food'
        : /\b(grocery|groceries|supermarket|vegetable|fruit)\b/.test(normalized)
          ? 'Groceries'
          : /\b(uber|ola|taxi|metro|bus|train|fuel|petrol|parking)\b/.test(
                normalized,
              )
            ? 'Transport'
            : /\b(rent|housing|landlord)\b/.test(normalized)
              ? 'Housing'
              : /\b(electricity|water bill|utility|internet|mobile bill)\b/.test(
                    normalized,
                  )
                ? 'Utilities'
                : /\b(pharmacy|hospital|clinic|doctor|medical)\b/.test(
                      normalized,
                    )
                  ? 'Health'
                  : /\b(netflix|spotify|subscription|membership)\b/.test(
                        normalized,
                      )
                    ? 'Subscriptions'
                    : /\b(shopping|store|amazon|flipkart)\b/.test(normalized)
                      ? 'Shopping'
                      : 'Other';
  return categories.find(
    (category) =>
      category.kind === kind &&
      category.name.toLocaleLowerCase() === preferredCategory.toLowerCase(),
  );
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

function validateConfirmable(
  transaction: StatementExtractedTransactionDocument,
  category: StatementCategoryDocument | undefined,
): void {
  if (
    !Number.isSafeInteger(transaction.amountPaise) ||
    transaction.amountPaise < 1 ||
    !Number.isFinite(transaction.transactionDate.getTime()) ||
    !transaction.description.trim() ||
    !category ||
    category.kind !== transaction.kind
  ) {
    throw new AppError(
      400,
      'STATEMENT_TRANSACTION_INCOMPLETE',
      'Add a valid date, amount, description, type, and matching category before confirming this transaction.',
    );
  }
}

export function createStatementService(
  repository: StatementRepository,
  storage: StatementStorage | null,
  processor: StatementProcessor,
): StatementService {
  async function getOwnedStatement(
    userId: Types.ObjectId,
    statementId: string,
  ): Promise<StatementDocument> {
    const statement = await repository.findStatement(
      userId,
      parseId(statementId, 'statement ID'),
    );
    if (!statement) {
      throw statementNotFound();
    }
    return statement;
  }

  async function detail(
    userId: Types.ObjectId,
    statement: StatementDocument,
  ): Promise<StatementDetailResponse> {
    const [transactions, categories] = await Promise.all([
      repository.listExtractedTransactions(userId, statement._id),
      repository.listCategories(userId),
    ]);
    const categoryMap = new Map(
      categories.map((category) => [category._id.toString(), category]),
    );
    return statementDetailResponseSchema.parse({
      statement: statementSummary(statement),
      transactions: transactions.map((transaction) =>
        extractedTransactionResponse(transaction, categoryMap),
      ),
    });
  }

  return {
    async upload(userId, file) {
      if (!storage) {
        throw new AppError(
          503,
          'STATEMENT_STORAGE_NOT_CONFIGURED',
          'Statement upload is unavailable until private Supabase Storage is configured on the backend.',
        );
      }
      const originalFileName = validateUpload(file);
      const sha256 = createHash('sha256').update(file.buffer).digest('hex');
      if (await repository.findStatementByHash(userId, sha256)) {
        throw new AppError(
          409,
          'DUPLICATE_STATEMENT_FILE',
          'This PDF has already been uploaded to your account.',
        );
      }

      const statementId = new Types.ObjectId();
      const storageObjectKey = `${userId.toString()}/${statementId.toString()}/${randomUUID()}.pdf`;
      await storage.uploadObject(storageObjectKey, file.buffer);

      let statement: StatementDocument;
      try {
        statement = await repository.createStatement(userId, statementId, {
          originalFileName,
          storageObjectKey,
          mimeType: 'application/pdf',
          fileSizeBytes: file.size,
          sha256,
          status: 'uploaded',
        });
      } catch (error) {
        await storage.removeObject(storageObjectKey);
        throw error;
      }

      statement.status = 'processing';
      await repository.saveStatement(statement);

      let processed: ProcessedStatement;
      try {
        processed = await processor.process(file.buffer);
      } catch (error) {
        statement.status = 'failed';
        statement.errorCode =
          error instanceof AppError
            ? error.code
            : 'STATEMENT_PROCESSING_FAILED';
        statement.errorMessage =
          error instanceof AppError
            ? error.message
            : 'Nemo could not process this PDF. Please try another statement.';
        await repository.saveStatement(statement);
        if (error instanceof AppError) {
          throw error;
        }
        throw new AppError(
          422,
          'STATEMENT_PROCESSING_FAILED',
          'Nemo could not process this PDF. Please try another statement.',
        );
      }

      await repository.ensureDefaultCategories(userId);
      const categories = await repository.listCategories(userId);
      const duplicateFingerprints =
        await repository.findPotentialDuplicateFingerprints(
          userId,
          processed.transactions,
        );
      const seenFingerprints = new Set<string>();
      const reviewRows = processed.transactions.map((transaction) => {
        const fingerprint = statementTransactionFingerprint(transaction);
        const possibleDuplicate =
          duplicateFingerprints.has(fingerprint) ||
          seenFingerprints.has(fingerprint);
        seenFingerprints.add(fingerprint);
        const suggestion = matchCategory(
          transaction.kind,
          transaction.description,
          categories,
        );
        return {
          transactionDate: transaction.transactionDate,
          amountPaise: transaction.amountPaise,
          description: transaction.description,
          kind: transaction.kind,
          ...(suggestion
            ? {
                categoryId: suggestion._id,
                suggestedCategoryId: suggestion._id,
              }
            : {}),
          status: 'pending' as const,
          possibleDuplicate,
        };
      });

      await repository.createExtractedTransactions(
        userId,
        statement._id,
        reviewRows,
      );
      statement.pageCount = processed.pageCount;
      statement.ocrUsed = processed.ocrUsed;
      statement.status = 'review_required';
      await repository.saveStatement(statement);
      return detail(userId, statement);
    },

    async list(userId) {
      const statements = await repository.listStatements(userId);
      return statementListResponseSchema.parse({
        statements: statements.map(statementSummary),
      });
    },

    async get(userId, statementId) {
      const statement = await getOwnedStatement(userId, statementId);
      return detail(userId, statement);
    },

    async reviewTransaction(
      userId,
      statementId,
      extractedTransactionId,
      input,
    ) {
      const statement = await getOwnedStatement(userId, statementId);
      if (statement.status !== 'review_required') {
        throw new AppError(
          409,
          'STATEMENT_NOT_REVIEWABLE',
          'This statement is not waiting for transaction review.',
        );
      }
      const transaction = await repository.findExtractedTransaction(
        userId,
        statement._id,
        parseId(extractedTransactionId, 'extracted transaction ID'),
      );
      if (!transaction || transaction.status === 'imported') {
        throw new AppError(
          404,
          'STATEMENT_TRANSACTION_NOT_FOUND',
          'The extracted transaction was not found.',
        );
      }
      const patch: StatementReviewPatch =
        statementReviewPatchSchema.parse(input);
      const changedExtractedValue =
        patch.transactionDate !== undefined ||
        patch.amountPaise !== undefined ||
        patch.description !== undefined ||
        patch.kind !== undefined ||
        patch.categoryId !== undefined;
      if (patch.transactionDate) {
        transaction.transactionDate = new Date(patch.transactionDate);
      }
      if (patch.amountPaise !== undefined) {
        transaction.amountPaise = patch.amountPaise;
      }
      if (patch.description !== undefined) {
        transaction.description = patch.description;
      }
      if (patch.kind) {
        transaction.kind = patch.kind;
      }
      if (patch.categoryId !== undefined) {
        transaction.categoryId = patch.categoryId
          ? new Types.ObjectId(patch.categoryId)
          : null;
      }
      if (patch.status) {
        if (patch.status === 'confirmed') {
          const categoryId = transaction.categoryId;
          const category = categoryId
            ? (await repository.listCategories(userId)).find((candidate) =>
                candidate._id.equals(categoryId),
              )
            : undefined;
          validateConfirmable(transaction, category);
        }
        transaction.status = patch.status;
      } else if (changedExtractedValue) {
        transaction.status = 'pending';
      }

      if (changedExtractedValue) {
        const [otherTransactions, duplicateFingerprints] = await Promise.all([
          repository.listExtractedTransactions(userId, statement._id),
          repository.findPotentialDuplicateFingerprints(userId, [
            {
              transactionDate: transaction.transactionDate,
              amountPaise: transaction.amountPaise,
              description: transaction.description,
              kind: transaction.kind,
            },
          ]),
        ]);
        const fingerprint = statementTransactionFingerprint({
          transactionDate: transaction.transactionDate,
          amountPaise: transaction.amountPaise,
          description: transaction.description,
          kind: transaction.kind,
        });
        transaction.possibleDuplicate =
          duplicateFingerprints.has(fingerprint) ||
          otherTransactions.some(
            (other) =>
              !other._id.equals(transaction._id) &&
              statementTransactionFingerprint({
                transactionDate: other.transactionDate,
                amountPaise: other.amountPaise,
                description: other.description,
                kind: other.kind,
              }) === fingerprint,
          );
      }
      await repository.saveExtractedTransaction(transaction);
      return detail(userId, statement);
    },

    async importConfirmed(userId, statementId) {
      const statement = await getOwnedStatement(userId, statementId);
      if (
        statement.status !== 'review_required' &&
        statement.status !== 'completed'
      ) {
        throw new AppError(
          409,
          'STATEMENT_NOT_READY',
          'This statement is not ready to import reviewed transactions.',
        );
      }

      const transactions = await repository.listExtractedTransactions(
        userId,
        statement._id,
      );
      if (transactions.some((transaction) => transaction.status === 'pending')) {
        throw new AppError(
          400,
          'STATEMENT_REVIEW_INCOMPLETE',
          'Confirm or reject every extracted transaction before importing.',
        );
      }

      const categories = await repository.listCategories(userId);
      let importedCount = 0;
      for (const transaction of transactions) {
        if (transaction.status !== 'confirmed') {
          continue;
        }
        const categoryId = transaction.categoryId;
        const category = categoryId
          ? categories.find((candidate) => candidate._id.equals(categoryId))
          : undefined;
        validateConfirmable(transaction, category);

        let importedTransactionId = await repository.findImportedTransaction(
          userId,
          statement._id,
          transaction._id,
        );
        if (!importedTransactionId) {
          try {
            importedTransactionId =
              await repository.createTransactionFromExtracted(transaction);
            importedCount += 1;
          } catch (error) {
            if (!isDuplicateKeyError(error)) {
              throw error;
            }
            importedTransactionId =
              await repository.findImportedTransaction(
                userId,
                statement._id,
                transaction._id,
              );
            if (!importedTransactionId) {
              throw error;
            }
          }
        }
        transaction.status = 'imported';
        transaction.importedTransactionId = importedTransactionId;
        await repository.saveExtractedTransaction(transaction);
      }

      const allTransactionsReviewed = transactions.every(
        (transaction) =>
          transaction.status === 'imported' ||
          transaction.status === 'rejected' ||
          transaction.status === 'confirmed',
      );
      if (allTransactionsReviewed) {
        statement.status = 'completed';
        delete statement.errorCode;
        delete statement.errorMessage;
      }
      await repository.saveStatement(statement);
      return statementImportResponseSchema.parse({
        statement: statementSummary(statement),
        transactionsImported: importedCount,
      });
    },
  };
}
