import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import type {
  AuthenticatedUser,
  VerifiedSupabaseIdentity,
} from '../auth/types.js';
import type { AppEnvironment } from '../config/env.js';
import { defaultCategories } from '../categories/default-categories.js';
import { AppError } from '../errors/app-error.js';
import { CategoryModel } from '../models/category.model.js';
import { StatementModel } from '../models/statement.model.js';
import { StatementExtractedTransactionModel } from '../models/statement-extracted-transaction.model.js';
import { TransactionModel } from '../models/transaction.model.js';
import type {
  NewStatementExtractedTransaction,
  StatementCategoryDocument,
  StatementDocument,
  StatementExtractedTransactionDocument,
  StatementRepository,
} from '../statements/statement-repository.js';
import {
  statementTransactionFingerprint,
} from '../statements/statement-repository.js';
import type {
  ExtractedStatementTransaction,
  StatementProcessor,
} from '../statements/statement-processor.js';
import { GenericBankStatementParser } from '../statements/statement-processor.js';
import type { StatementStorage } from '../statements/statement-storage.js';
import { createStatementService } from '../statements/statement-service.js';

const environment: AppEnvironment = {
  NODE_ENV: 'test',
  PORT: 4000,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/nemoai-test',
  SUPABASE_URL: 'https://nemo-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  STATEMENT_STORAGE_BUCKET: 'bank-statements',
  CORS_ORIGIN: 'http://localhost:8081',
};
const identityA: VerifiedSupabaseIdentity = {
  id: '98be0f66-f20e-4e16-a4cf-019e66e91fda',
  email: 'person-a@example.com',
  userMetadata: {},
};
const identityB: VerifiedSupabaseIdentity = {
  id: 'fe2f218c-ed6d-437c-a32a-3ca4a0560a0c',
  email: 'person-b@example.com',
  userMetadata: {},
};
const ownerA = new Types.ObjectId('0123456789abcdef01234567');
const ownerB = new Types.ObjectId('fedcba987654321001234567');
const profiles = new Map<string, AuthenticatedUser>([
  [
    identityA.id,
    {
      userId: ownerA,
      supabaseUserId: identityA.id,
      email: identityA.email ?? 'person-a@example.com',
      displayName: 'Person A',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ],
  [
    identityB.id,
    {
      userId: ownerB,
      supabaseUserId: identityB.id,
      email: identityB.email ?? 'person-b@example.com',
      displayName: 'Person B',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ],
]);
const pdfBytes = Buffer.from('%PDF-1.7\nfixture', 'ascii');
const transactionDate = new Date('2026-12-17T00:00:00.000Z');

class MemoryStatementRepository implements StatementRepository {
  readonly statements = new Map<string, StatementDocument>();
  readonly extractedTransactions = new Map<
    string,
    StatementExtractedTransactionDocument
  >();
  readonly categories: StatementCategoryDocument[] = [];
  readonly importedTransactions = new Map<
    string,
    ReturnType<typeof TransactionModel.hydrate>
  >();
  readonly existingTransactions: ExtractedStatementTransaction[] = [];

  constructor() {
    for (const [index, category] of defaultCategories.entries()) {
      this.categories.push(
        CategoryModel.hydrate({
          _id: new Types.ObjectId(
            (index + 1).toString(16).padStart(24, '0'),
          ),
          userId: ownerA,
          name: category.name,
          kind: category.kind,
          isArchived: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );
    }
  }

  async ensureDefaultCategories(_userId: Types.ObjectId): Promise<void> {}

  async listCategories(
    userId: Types.ObjectId,
  ): Promise<StatementCategoryDocument[]> {
    return this.categories.filter((category) => category.userId.equals(userId));
  }

  async createStatement(
    userId: Types.ObjectId,
    id: Types.ObjectId,
    values: Pick<
      StatementDocument,
      | 'originalFileName'
      | 'storageObjectKey'
      | 'mimeType'
      | 'fileSizeBytes'
      | 'sha256'
      | 'status'
    >,
  ): Promise<StatementDocument> {
    const now = new Date();
    const statement = StatementModel.hydrate({
      _id: id,
      userId,
      ...values,
      createdAt: now,
      updatedAt: now,
    });
    this.statements.set(statement._id.toString(), statement);
    return statement;
  }

  async findStatement(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
  ): Promise<StatementDocument | null> {
    const statement = this.statements.get(statementId.toString());
    return statement?.userId.equals(userId) ? statement : null;
  }

  async findStatementByHash(
    userId: Types.ObjectId,
    sha256: string,
  ): Promise<StatementDocument | null> {
    return (
      [...this.statements.values()].find(
        (statement) =>
          statement.userId.equals(userId) && statement.sha256 === sha256,
      ) ?? null
    );
  }

  async listStatements(
    userId: Types.ObjectId,
  ): Promise<StatementDocument[]> {
    return [...this.statements.values()].filter((statement) =>
      statement.userId.equals(userId),
    );
  }

  async saveStatement(
    statement: StatementDocument,
  ): Promise<StatementDocument> {
    statement.updatedAt = new Date();
    this.statements.set(statement._id.toString(), statement);
    return statement;
  }

  async createExtractedTransactions(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
    transactions: NewStatementExtractedTransaction[],
  ): Promise<StatementExtractedTransactionDocument[]> {
    return transactions.map((transaction) => {
      const now = new Date();
      const document = StatementExtractedTransactionModel.hydrate({
        _id: new Types.ObjectId(),
        userId,
        statementId,
        ...transaction,
        createdAt: now,
        updatedAt: now,
      });
      this.extractedTransactions.set(document._id.toString(), document);
      return document;
    });
  }

  async listExtractedTransactions(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
  ): Promise<StatementExtractedTransactionDocument[]> {
    return [...this.extractedTransactions.values()].filter(
      (transaction) =>
        transaction.userId.equals(userId) &&
        transaction.statementId.equals(statementId),
    );
  }

  async findExtractedTransaction(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
    extractedTransactionId: Types.ObjectId,
  ): Promise<StatementExtractedTransactionDocument | null> {
    const transaction = this.extractedTransactions.get(
      extractedTransactionId.toString(),
    );
    return transaction?.userId.equals(userId) &&
      transaction.statementId.equals(statementId)
      ? transaction
      : null;
  }

  async saveExtractedTransaction(
    transaction: StatementExtractedTransactionDocument,
  ): Promise<StatementExtractedTransactionDocument> {
    transaction.updatedAt = new Date();
    this.extractedTransactions.set(transaction._id.toString(), transaction);
    return transaction;
  }

  async findPotentialDuplicateFingerprints(
    userId: Types.ObjectId,
    transactions: ExtractedStatementTransaction[],
  ): Promise<Set<string>> {
    const candidates = transactions.map(statementTransactionFingerprint);
    const matching = this.existingTransactions
      .filter((_transaction, index) => userId.equals(ownerA) && candidates.includes(
        statementTransactionFingerprint(this.existingTransactions[index]!),
      ))
      .map(statementTransactionFingerprint);
    return new Set(matching);
  }

  async findImportedTransaction(
    userId: Types.ObjectId,
    statementId: Types.ObjectId,
    extractedTransactionId: Types.ObjectId,
  ): Promise<Types.ObjectId | null> {
    const transaction = this.importedTransactions.get(
      extractedTransactionId.toString(),
    );
    return transaction?.userId.equals(userId) &&
      transaction.statementId?.equals(statementId)
      ? transaction._id
      : null;
  }

  async createTransactionFromExtracted(
    extracted: StatementExtractedTransactionDocument,
  ): Promise<Types.ObjectId> {
    const transaction = TransactionModel.hydrate({
      _id: new Types.ObjectId(),
      userId: extracted.userId,
      categoryId: extracted.categoryId,
      kind: extracted.kind,
      amountPaise: extracted.amountPaise,
      transactionDate: extracted.transactionDate,
      description: extracted.description,
      statementId: extracted.statementId,
      statementTransactionId: extracted._id,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.importedTransactions.set(extracted._id.toString(), transaction);
    return transaction._id;
  }
}

class MemoryStatementStorage implements StatementStorage {
  readonly objects = new Map<string, Buffer>();

  async uploadObject(key: string, content: Buffer): Promise<void> {
    this.objects.set(key, content);
  }

  async removeObject(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

class FixedStatementProcessor implements StatementProcessor {
  constructor(
    readonly transactions: ExtractedStatementTransaction[],
    readonly ocrUsed = false,
  ) {}

  async process(): Promise<{
    pageCount: number;
    ocrUsed: boolean;
    transactions: ExtractedStatementTransaction[];
  }> {
    return {
      pageCount: 1,
      ocrUsed: this.ocrUsed,
      transactions: this.transactions,
    };
  }
}

function statementRow(
  date: string,
  description: string,
  debit: string,
  credit: string,
  balance: string,
): string {
  return [
    date.padEnd(12),
    description.padEnd(28),
    debit.padEnd(16),
    credit.padEnd(16),
    balance,
  ].join('');
}

function supportedStatementText(): string {
  return [
    [
      'Date'.padEnd(12),
      'Description'.padEnd(28),
      'Withdrawal'.padEnd(16),
      'Deposit'.padEnd(16),
      'Balance',
    ].join(''),
    statementRow('17/12/2026', 'UPI CAFE', '250.50', '', '1500.00'),
    statementRow('18/12/2026', 'MONTHLY SALARY', '', '50000.00', '51500.00'),
  ].join('\n');
}

function headers(token = 'tokenA'): HeadersInit {
  return { authorization: `Bearer ${token}` };
}

async function startServer(
  service: ReturnType<typeof createStatementService>,
) {
  const server = createApp(environment, {
    verifySupabaseToken: async (token) => {
      if (token === 'tokenA') {
        return identityA;
      }
      if (token === 'tokenB') {
        return identityB;
      }
      throw new Error('Invalid test token.');
    },
    resolveProfile: async (identity) => {
      const profile = profiles.get(identity.id);
      if (!profile) {
        throw new Error('Unknown test identity.');
      }
      return profile;
    },
    statementService: service,
  }).listen(0);
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

function fileForm(
  content: Buffer = pdfBytes,
  mimeType = 'application/pdf',
  fileName = 'statement.pdf',
): FormData {
  const form = new FormData();
  const bytes = new Uint8Array(content.length);
  bytes.set(content);
  form.append(
    'file',
    new Blob([bytes], { type: mimeType }),
    fileName,
  );
  return form;
}

test('generic parser extracts table transactions using exact integer paise and rejects incomplete rows', () => {
  const parser = new GenericBankStatementParser();
  const transactions = parser.parse(supportedStatementText());
  assert.equal(transactions.length, 2);
  assert.equal(transactions[0]?.amountPaise, 25050);
  assert.equal(transactions[0]?.kind, 'expense');
  assert.equal(
    transactions[0]?.transactionDate.toISOString(),
    '2026-12-17T00:00:00.000Z',
  );
  assert.equal(transactions[1]?.amountPaise, 5_000_000);
  assert.equal(transactions[1]?.kind, 'income');

  const invalidRow = [
    ...supportedStatementText().split('\n').slice(0, 2),
    statementRow('19/12/2026', 'UNREADABLE ROW', 'unknown', '', '2000.00'),
  ].join('\n');
  assert.throws(
    () => parser.parse(invalidRow),
    (error: unknown) =>
      error instanceof AppError &&
      error.code === 'STATEMENT_AMOUNT_UNREADABLE',
  );
  assert.equal(parser.supports('Account summary without transaction columns'), false);
});

test('statement upload, review, duplicate warning, and confirmed-only import stay owner-scoped', async () => {
  const repository = new MemoryStatementRepository();
  const storage = new MemoryStatementStorage();
  const rows: ExtractedStatementTransaction[] = [
    {
      transactionDate,
      amountPaise: 25050,
      description: 'UPI CAFE',
      kind: 'expense',
    },
    {
      transactionDate: new Date('2026-12-18T00:00:00.000Z'),
      amountPaise: 5_000_000,
      description: 'MONTHLY SALARY',
      kind: 'income',
    },
  ];
  repository.existingTransactions.push(rows[0]!);
  const service = createStatementService(
    repository,
    storage,
    new FixedStatementProcessor(rows, true),
  );
  const server = await startServer(service);

  try {
    const upload = await fetch(`${server.baseUrl}/api/statements`, {
      method: 'POST',
      headers: headers(),
      body: fileForm(),
    });
    assert.equal(upload.status, 201);
    const detail = await upload.json();
    assert.equal(detail.statement.status, 'review_required');
    assert.equal(detail.transactions.length, 2);
    assert.equal(detail.transactions[0].possibleDuplicate, true);
    assert.equal(detail.transactions[0].status, 'pending');
    assert.equal(detail.transactions[0].categoryName, 'Food');
    assert.equal(storage.objects.size, 1);
    const statementId = detail.statement.id as string;
    const expense = detail.transactions[0];
    const income = detail.transactions[1];

    const crossOwnerRead = await fetch(
      `${server.baseUrl}/api/statements/${statementId}`,
      { headers: headers('tokenB') },
    );
    assert.equal(crossOwnerRead.status, 404);
    const crossOwnerImport = await fetch(
      `${server.baseUrl}/api/statements/${statementId}/import`,
      { method: 'POST', headers: headers('tokenB') },
    );
    assert.equal(crossOwnerImport.status, 404);

    const spoofedReview = await fetch(
      `${server.baseUrl}/api/statements/${statementId}/transactions/${expense.id}`,
      {
        method: 'PATCH',
        headers: { ...headers(), 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'confirmed', userId: ownerB.toString() }),
      },
    );
    assert.equal(spoofedReview.status, 400);

    const confirmedExpense = await fetch(
      `${server.baseUrl}/api/statements/${statementId}/transactions/${expense.id}`,
      {
        method: 'PATCH',
        headers: { ...headers(), 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'confirmed' }),
      },
    );
    assert.equal(confirmedExpense.status, 200);

    const importOne = await fetch(
      `${server.baseUrl}/api/statements/${statementId}/import`,
      { method: 'POST', headers: headers() },
    );
    assert.equal(importOne.status, 400);
    assert.equal((await importOne.json()).error.code, 'STATEMENT_REVIEW_INCOMPLETE');
    assert.equal(repository.importedTransactions.size, 0);

    const rejectIncome = await fetch(
      `${server.baseUrl}/api/statements/${statementId}/transactions/${income.id}`,
      {
        method: 'PATCH',
        headers: { ...headers(), 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'rejected' }),
      },
    );
    assert.equal(rejectIncome.status, 200);
    const completeReview = await fetch(
      `${server.baseUrl}/api/statements/${statementId}/import`,
      { method: 'POST', headers: headers() },
    );
    const completed = await completeReview.json();
    assert.equal(completed.statement.status, 'completed');
    assert.equal(completed.transactionsImported, 1);
    assert.equal(repository.importedTransactions.size, 1);

    const retryImport = await fetch(
      `${server.baseUrl}/api/statements/${statementId}/import`,
      { method: 'POST', headers: headers() },
    );
    assert.equal((await retryImport.json()).transactionsImported, 0);

    const unauthenticated = await fetch(`${server.baseUrl}/api/statements`);
    assert.equal(unauthenticated.status, 401);
  } finally {
    await server.close();
  }
});

test('statement upload rejects non-PDF content and persists safe processing failures', async () => {
  const repository = new MemoryStatementRepository();
  const storage = new MemoryStatementStorage();
  const service = createStatementService(repository, storage, {
    async process() {
      throw new AppError(
        422,
        'UNSUPPORTED_STATEMENT_FORMAT',
        'This statement layout is not supported yet. No transactions were imported.',
      );
    },
  });
  const server = await startServer(service);

  try {
    const invalidFile = await fetch(`${server.baseUrl}/api/statements`, {
      method: 'POST',
      headers: headers(),
      body: fileForm(Buffer.from('not a PDF'), 'application/pdf'),
    });
    assert.equal(invalidFile.status, 415);
    assert.equal(storage.objects.size, 0);

    const unsupported = await fetch(`${server.baseUrl}/api/statements`, {
      method: 'POST',
      headers: headers(),
      body: fileForm(),
    });
    assert.equal(unsupported.status, 422);
    assert.equal(repository.statements.size, 1);
    const failed = [...repository.statements.values()][0];
    assert.equal(failed?.status, 'failed');
    assert.equal(failed?.errorCode, 'UNSUPPORTED_STATEMENT_FORMAT');
  } finally {
    await server.close();
  }
});
