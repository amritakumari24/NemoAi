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
import {
  calculateDashboardSummary,
} from '../dashboard/dashboard-calculation-service.js';
import type {
  DashboardRepository,
  MonthlyDashboardTotals,
} from '../dashboard/dashboard-repository.js';
import { AppError } from '../errors/app-error.js';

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
const categoryA = new Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa');
const categoryB = new Types.ObjectId('bbbbbbbbbbbbbbbbbbbbbbbb');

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

const ownerTotals: MonthlyDashboardTotals = {
  incomePaise: '100000',
  expensesPaise: '50000',
  recordedTransactionCount: 3,
  expenseCategories: [
    { categoryId: categoryB.toString(), amountPaise: '20000' },
    { categoryId: categoryA.toString(), amountPaise: '30000' },
  ],
};

class MemoryDashboardRepository implements DashboardRepository {
  lastRange: { start: Date; end: Date } | null = null;
  ownerTotals = ownerTotals;

  async getMonthlyTotals(
    userId: Types.ObjectId,
    start: Date,
    end: Date,
  ): Promise<MonthlyDashboardTotals> {
    this.lastRange = { start, end };
    return userId.equals(ownerA)
      ? this.ownerTotals
      : {
          incomePaise: '0',
          expensesPaise: '0',
          recordedTransactionCount: 0,
          expenseCategories: [],
        };
  }

  async listBudgets(userId: Types.ObjectId) {
    return userId.equals(ownerA)
      ? [{
          id: 'cccccccccccccccccccccccc',
          categoryId: categoryA.toString(),
          limitPaise: 50000,
        }]
      : [];
  }

  async listSavingsGoals(userId: Types.ObjectId) {
    return userId.equals(ownerA)
      ? [
          {
            id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
            name: 'Emergency fund',
            targetPaise: 1000000,
            savedPaise: 250000,
            status: 'active' as const,
          },
        ]
      : [];
  }

  async listRecentTransactions(userId: Types.ObjectId) {
    return userId.equals(ownerA)
      ? [
          {
            id: 'cccccccccccccccccccccccc',
            categoryId: categoryA.toString(),
            kind: 'expense' as const,
            amountPaise: 25000,
            transactionDate: '2026-02-14T00:00:00.000Z',
            description: 'Groceries',
          },
        ]
      : [];
  }

  async findCategories(userId: Types.ObjectId, categoryIds: string[]) {
    if (!userId.equals(ownerA)) {
      return [];
    }
    return [
      ...(categoryIds.includes(categoryA.toString())
        ? [
          {
            id: categoryA.toString(),
            name: 'Groceries',
            kind: 'expense' as const,
            color: '#24B47E',
          },
          ]
        : []),
      ...(categoryIds.includes(categoryB.toString())
        ? [
            {
              id: categoryB.toString(),
              name: 'Dining',
              kind: 'expense' as const,
            },
          ]
        : []),
    ];
  }
}

async function startDashboardServer(repository: DashboardRepository) {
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
    dashboardRepository: repository,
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

test('dashboard calculations preserve paise precision and reject unsafe totals', () => {
  const summary = calculateDashboardSummary('2026-02', {
    incomePaise: '12345',
    expensesPaise: '6789',
    recordedTransactionCount: 3,
    expenseCategories: [],
  });
  assert.equal(summary.netCashFlowPaise, 5556);
  assert.equal(summary.availableBalancePaise, null);
  assert.equal(summary.safeToSpendPaise, null);
  assert.match(summary.safeToSpendReason, /verified account balance/);

  assert.throws(
    () =>
      calculateDashboardSummary('2026-02', {
        incomePaise: '9007199254740992',
        expensesPaise: '0',
        recordedTransactionCount: 1,
        expenseCategories: [],
      }),
    (error: unknown) =>
      error instanceof AppError && error.code === 'DASHBOARD_TOTAL_OVERFLOW',
  );
});

test('dashboard endpoints are authenticated, month-filtered, and owner-scoped', async () => {
  const repository = new MemoryDashboardRepository();
  const server = await startDashboardServer(repository);

  try {
    const summaryResponse = await fetch(
      `${server.baseUrl}/api/dashboard/summary?month=2026-02`,
      { headers: { authorization: 'Bearer tokenA' } },
    );
    assert.equal(summaryResponse.status, 200);
    const summaryResult = await summaryResponse.json();
    assert.equal(summaryResult.summary.month, '2026-02');
    assert.equal(summaryResult.summary.netCashFlowPaise, 50000);
    assert.equal(summaryResult.summary.availableBalancePaise, null);
    assert.deepEqual(repository.lastRange, {
      start: new Date('2026-02-01T00:00:00.000Z'),
      end: new Date('2026-03-01T00:00:00.000Z'),
    });

    const dashboardResponse = await fetch(
      `${server.baseUrl}/api/dashboard?month=2026-02`,
      { headers: { authorization: 'Bearer tokenA' } },
    );
    assert.equal(dashboardResponse.status, 200);
    const dashboard = await dashboardResponse.json();
    assert.equal(dashboard.expenseBreakdown[0].categoryName, 'Groceries');
    assert.equal(dashboard.expenseBreakdown[0].sharePercent, 60);
    assert.equal(dashboard.expenseBreakdown[1].categoryName, 'Dining');
    assert.equal(dashboard.expenseBreakdown[1].sharePercent, 40);
    assert.equal(dashboard.budgetProgress[0].remainingPaise, 20000);
    assert.equal(dashboard.budgetProgress[0].progressPercent, 60);
    assert.equal(dashboard.insight.kind, 'largest_expense_category');
    assert.equal(dashboard.insight.largestCategoryName, 'Groceries');
    assert.equal(dashboard.savingsGoals[0].savedPaise, 250000);
    assert.equal(dashboard.savingsGoals[0].progressPercent, 25);
    assert.equal(dashboard.recentTransactions[0].description, 'Groceries');

    repository.ownerTotals = { ...ownerTotals, incomePaise: '120000' };
    const refreshedSummaryResponse = await fetch(
      `${server.baseUrl}/api/dashboard/summary?month=2026-02`,
      { headers: { authorization: 'Bearer tokenA' } },
    );
    const refreshedSummary = await refreshedSummaryResponse.json();
    assert.equal(refreshedSummary.summary.netCashFlowPaise, 70000);

    const otherOwnerResponse = await fetch(
      `${server.baseUrl}/api/dashboard?month=2026-02`,
      { headers: { authorization: 'Bearer tokenB' } },
    );
    const otherOwner = await otherOwnerResponse.json();
    assert.equal(otherOwner.summary.recordedTransactionCount, 0);
    assert.equal(otherOwner.insight.kind, 'no_activity');
    assert.deepEqual(otherOwner.expenseBreakdown, []);
    assert.deepEqual(otherOwner.budgetProgress, []);
    assert.deepEqual(otherOwner.recentTransactions, []);

    const invalidMonthResponse = await fetch(
      `${server.baseUrl}/api/dashboard?month=2026-13`,
      { headers: { authorization: 'Bearer tokenA' } },
    );
    assert.equal(invalidMonthResponse.status, 400);

    const unauthorizedResponse = await fetch(
      `${server.baseUrl}/api/dashboard/summary?month=2026-02`,
    );
    assert.equal(unauthorizedResponse.status, 401);
  } finally {
    await server.close();
  }
});
