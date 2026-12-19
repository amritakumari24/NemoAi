import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import type {
  AuthenticatedUser,
  VerifiedIdentity,
} from '../auth/types.js';
import type { AppEnvironment } from '../config/env.js';
import { defaultCategories } from '../categories/default-categories.js';
import { CategoryModel } from '../models/category.model.js';
import { TransactionModel } from '../models/transaction.model.js';
import type {
  CategoryDocument,
  TransactionDocument,
  TransactionListFilters,
  TransactionRepository,
} from '../transactions/transaction-repository.js';

const environment: AppEnvironment = {
  NODE_ENV: 'test',
  PORT: 4000,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/nemoai-test',
  AUTH_JWT_SECRET: 'test-secret-with-at-least-thirty-two-characters',
  SMTP_PORT: 587,
  PASSWORD_RESET_URL: 'nemoai://reset-password',
  CORS_ORIGIN: 'http://localhost:8081',
};

const identities: Record<string, VerifiedIdentity> = {
  tokenA: {
    id: '98be0f66-f20e-4e16-a4cf-019e66e91fda',
    email: 'person-a@example.com',
    userMetadata: {},
  },
  tokenB: {
    id: 'fe2f218c-ed6d-437c-a32a-3ca4a0560a0c',
    email: 'person-b@example.com',
    userMetadata: {},
  },
};

const profiles = new Map<string, AuthenticatedUser>(
  Object.values(identities).map((identity, index) => [
    identity.id,
    {
      userId: new Types.ObjectId(
        index === 0
          ? '0123456789abcdef01234567'
          : 'fedcba987654321001234567',
      ),
      email: identity.email ?? `person-${index}@example.com`,
      displayName: `Person ${index + 1}`,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ]),
);

class MemoryTransactionRepository implements TransactionRepository {
  private readonly categories: CategoryDocument[] = [];
  private readonly transactions: TransactionDocument[] = [];

  async ensureDefaultCategories(userId: Types.ObjectId): Promise<void> {
    for (const category of defaultCategories) {
      const exists = this.categories.some(
        (saved) =>
          saved.userId.equals(userId) &&
          saved.name === category.name &&
          saved.kind === category.kind,
      );
      if (!exists) {
        this.categories.push(
          new CategoryModel({ ...category, userId }) as CategoryDocument,
        );
      }
    }
  }

  async listCategories(
    userId: Types.ObjectId,
    kind?: 'income' | 'expense',
  ): Promise<CategoryDocument[]> {
    return this.categories.filter(
      (category) =>
        category.userId.equals(userId) &&
        !category.isArchived &&
        (!kind || category.kind === kind),
    );
  }

  async findCategory(
    userId: Types.ObjectId,
    categoryId: Types.ObjectId,
    kind: 'income' | 'expense',
  ): Promise<CategoryDocument | null> {
    return (
      this.categories.find(
        (category) =>
          category.userId.equals(userId) &&
          category._id.equals(categoryId) &&
          category.kind === kind &&
          !category.isArchived,
      ) ?? null
    );
  }

  async findCategoriesByIds(
    userId: Types.ObjectId,
    categoryIds: Types.ObjectId[],
  ): Promise<CategoryDocument[]> {
    return this.categories.filter(
      (category) =>
        category.userId.equals(userId) &&
        categoryIds.some((id) => id.equals(category._id)),
    );
  }

  async listTransactions(
    userId: Types.ObjectId,
    filters: TransactionListFilters,
  ): Promise<{ transactions: TransactionDocument[]; total: number }> {
    const matched = this.transactions
      .filter((transaction) => transaction.userId.equals(userId))
      .filter((transaction) => !filters.kind || transaction.kind === filters.kind)
      .filter(
        (transaction) =>
          !filters.categoryId ||
          transaction.categoryId.equals(filters.categoryId),
      )
      .filter(
        (transaction) =>
          !filters.from || transaction.transactionDate >= filters.from,
      )
      .filter(
        (transaction) =>
          !filters.until || transaction.transactionDate < filters.until,
      )
      .filter(
        (transaction) =>
          !filters.q ||
          transaction.description
            .toLowerCase()
            .includes(filters.q.toLowerCase()),
      )
      .sort(
        (left, right) =>
          right.transactionDate.getTime() - left.transactionDate.getTime(),
      );
    const offset = (filters.page - 1) * filters.limit;
    return {
      transactions: matched.slice(offset, offset + filters.limit),
      total: matched.length,
    };
  }

  async listTransactionHistory(
    userId: Types.ObjectId,
    from: Date,
    until: Date,
    limit: number,
  ): Promise<TransactionDocument[]> {
    return this.transactions
      .filter(
        (transaction) =>
          transaction.userId.equals(userId) &&
          transaction.transactionDate >= from &&
          transaction.transactionDate < until,
      )
      .sort(
        (left, right) =>
          right.transactionDate.getTime() - left.transactionDate.getTime(),
      )
      .slice(0, limit);
  }

  async findTransaction(
    userId: Types.ObjectId,
    transactionId: Types.ObjectId,
  ): Promise<TransactionDocument | null> {
    return (
      this.transactions.find(
        (transaction) =>
          transaction.userId.equals(userId) &&
          transaction._id.equals(transactionId),
      ) ?? null
    );
  }

  async createTransaction(
    userId: Types.ObjectId,
    input: {
      categoryId: string;
      kind: 'income' | 'expense';
      amountPaise: number;
      transactionDate: string;
      description: string;
    },
  ): Promise<TransactionDocument> {
    const transaction = new TransactionModel({
      userId,
      categoryId: new Types.ObjectId(input.categoryId),
      kind: input.kind,
      amountPaise: input.amountPaise,
      transactionDate: new Date(input.transactionDate),
      description: input.description,
    }) as TransactionDocument;
    this.transactions.push(transaction);
    return transaction;
  }

  async saveTransaction(
    transaction: TransactionDocument,
  ): Promise<TransactionDocument> {
    return transaction;
  }

  async deleteTransaction(transaction: TransactionDocument): Promise<void> {
    const index = this.transactions.indexOf(transaction);
    if (index >= 0) {
      this.transactions.splice(index, 1);
    }
  }
}

async function startTransactionServer() {
  const server = createApp(environment, {
    verifyAccessToken: async (token) => {
      const identity = identities[token];
      if (!identity) {
        throw new Error('Invalid test token.');
      }
      return identity;
    },
    resolveProfile: async (identity) => {
      const profile = profiles.get(identity.id);
      if (!profile) {
        throw new Error('Unknown test identity.');
      }
      return profile;
    },
    transactionRepository: new MemoryTransactionRepository(),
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

test('transactions support scoped CRUD, category ownership, and filters', async () => {
  const server = await startTransactionServer();
  const headersA = {
    authorization: 'Bearer tokenA',
    'content-type': 'application/json',
  };
  const headersB = {
    authorization: 'Bearer tokenB',
    'content-type': 'application/json',
  };

  try {
    const categoriesResponse = await fetch(
      `${server.baseUrl}/api/categories?kind=expense`,
      { headers: headersA },
    );
    assert.equal(categoriesResponse.status, 200);
    const categoriesResult = await categoriesResponse.json();
    assert.ok(categoriesResult.categories.length >= 5);
    const foodCategory = categoriesResult.categories.find(
      (category: { name: string }) => category.name === 'Food',
    );
    assert.ok(foodCategory);

    const categoriesForB = await fetch(`${server.baseUrl}/api/categories`, {
      headers: headersB,
    });
    const categoriesResultB = await categoriesForB.json();
    assert.ok(
      !categoriesResultB.categories.some(
        (category: { id: string }) => category.id === foodCategory.id,
      ),
    );

    const createResponse = await fetch(
      `${server.baseUrl}/api/transactions`,
      {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({
          categoryId: foodCategory.id,
          kind: 'expense',
          amountPaise: 12550,
          transactionDate: '2026-12-17T00:00:00.000Z',
          description: 'Lunch',
        }),
      },
    );
    assert.equal(createResponse.status, 201);
    const created = await createResponse.json();
    assert.equal(created.amountPaise, 12550);
    assert.equal(created.categoryName, 'Food');

    const invalidAmountResponse = await fetch(
      `${server.baseUrl}/api/transactions`,
      {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({
          categoryId: foodCategory.id,
          kind: 'expense',
          amountPaise: 0,
          transactionDate: '2026-12-17T00:00:00.000Z',
        }),
      },
    );
    assert.equal(invalidAmountResponse.status, 400);

    const categoryTheftResponse = await fetch(
      `${server.baseUrl}/api/transactions`,
      {
        method: 'POST',
        headers: headersB,
        body: JSON.stringify({
          categoryId: foodCategory.id,
          kind: 'expense',
          amountPaise: 100,
          transactionDate: '2026-12-17T00:00:00.000Z',
        }),
      },
    );
    assert.equal(categoryTheftResponse.status, 404);

    const ownerListResponse = await fetch(
      `${server.baseUrl}/api/transactions?q=lunch&kind=expense&categoryId=${foodCategory.id}&from=2026-12-17&to=2026-12-17`,
      { headers: headersA },
    );
    assert.equal(ownerListResponse.status, 200);
    const ownerList = await ownerListResponse.json();
    assert.equal(ownerList.total, 1);
    assert.equal(ownerList.transactions[0].id, created.id);

    const otherOwnerList = await fetch(
      `${server.baseUrl}/api/transactions`,
      { headers: headersB },
    );
    assert.equal((await otherOwnerList.json()).total, 0);

    const deniedUpdate = await fetch(
      `${server.baseUrl}/api/transactions/${created.id}`,
      {
        method: 'PATCH',
        headers: headersB,
        body: JSON.stringify({ amountPaise: 20000 }),
      },
    );
    assert.equal(deniedUpdate.status, 404);

    const updateResponse = await fetch(
      `${server.baseUrl}/api/transactions/${created.id}`,
      {
        method: 'PATCH',
        headers: headersA,
        body: JSON.stringify({
          amountPaise: 20000,
          description: 'Updated lunch',
        }),
      },
    );
    assert.equal(updateResponse.status, 200);
    const updated = await updateResponse.json();
    assert.equal(updated.amountPaise, 20000);
    assert.equal(updated.description, 'Updated lunch');

    const deniedDelete = await fetch(
      `${server.baseUrl}/api/transactions/${created.id}`,
      { method: 'DELETE', headers: headersB },
    );
    assert.equal(deniedDelete.status, 404);

    const deleteResponse = await fetch(
      `${server.baseUrl}/api/transactions/${created.id}`,
      { method: 'DELETE', headers: headersA },
    );
    assert.equal(deleteResponse.status, 204);
    const afterDelete = await fetch(`${server.baseUrl}/api/transactions`, {
      headers: headersA,
    });
    assert.equal((await afterDelete.json()).total, 0);
  } finally {
    await server.close();
  }
});

test('recurring expense suggestions use bounded owner history and evidence only', async () => {
  const server = await startTransactionServer();
  const headers = {
    authorization: 'Bearer tokenA',
    'content-type': 'application/json',
  };
  try {
    const unauthenticated = await fetch(
      `${server.baseUrl}/api/transactions/recurring`,
    );
    assert.equal(unauthenticated.status, 401);

    const categoryResponse = await fetch(
      `${server.baseUrl}/api/categories?kind=expense`,
      { headers },
    );
    const categories = await categoryResponse.json();
    const subscriptions = categories.categories.find(
      (category: { name: string }) => category.name === 'Subscriptions',
    );
    assert.ok(subscriptions);

    for (const daysAgo of [84, 56, 28]) {
      const date = new Date();
      date.setUTCDate(date.getUTCDate() - daysAgo);
      date.setUTCHours(12, 0, 0, 0);
      const created = await fetch(`${server.baseUrl}/api/transactions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          categoryId: subscriptions.id,
          kind: 'expense',
          amountPaise: 12000,
          transactionDate: date.toISOString(),
          description: 'Video service',
        }),
      });
      assert.equal(created.status, 201);
    }

    const suggestionsResponse = await fetch(
      `${server.baseUrl}/api/transactions/recurring`,
      { headers },
    );
    assert.equal(suggestionsResponse.status, 200);
    const suggestions = await suggestionsResponse.json();
    assert.equal(suggestions.candidates.length, 1);
    assert.equal(suggestions.candidates[0].frequency, 'monthly');
    assert.equal(suggestions.candidates[0].occurrenceCount, 3);
    assert.match(suggestions.disclaimer, /not confirmed subscriptions/);

    const otherOwnerResponse = await fetch(
      `${server.baseUrl}/api/transactions/recurring`,
      { headers: { authorization: 'Bearer tokenB' } },
    );
    const otherOwner = await otherOwnerResponse.json();
    assert.deepEqual(otherOwner.candidates, []);
  } finally {
    await server.close();
  }
});
