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
import type {
  DashboardBudgetRecord,
  DashboardCategoryRecord,
  DashboardRepository,
  DashboardSavingsGoalRecord,
  DashboardTransactionRecord,
  MonthlyDashboardTotals,
} from '../dashboard/dashboard-repository.js';
import type {
  BudgetCategoryDocument,
  BudgetDocument,
  BudgetRepository,
} from '../budgets/budget-repository.js';
import type { GoalRepository, SavingsGoalDocument } from '../goals/goal-repository.js';
import type { BudgetCreate } from '@nemo/shared';
import { BudgetModel, CategoryModel, SavingsGoalModel } from '../models/index.js';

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
const incomeCategory = new Types.ObjectId('cccccccccccccccccccccccc');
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

const categoryDocuments = [
  new CategoryModel({
    _id: categoryA,
    userId: ownerA,
    name: 'Groceries',
    kind: 'expense',
  }),
  new CategoryModel({
    _id: categoryB,
    userId: ownerB,
    name: 'Dining',
    kind: 'expense',
  }),
  new CategoryModel({
    _id: incomeCategory,
    userId: ownerA,
    name: 'Salary',
    kind: 'income',
  }),
];

class MemoryBudgetRepository implements BudgetRepository {
  readonly documents = new Map<string, BudgetDocument>();

  async findExpenseCategory(
    userId: Types.ObjectId,
    categoryId: Types.ObjectId,
  ): Promise<BudgetCategoryDocument | null> {
    return (
      categoryDocuments.find(
        (category) =>
          category._id.equals(categoryId) &&
          category.userId.equals(userId) &&
          category.kind === 'expense' &&
          !category.isArchived,
      ) ?? null
    );
  }

  async findBudget(
    userId: Types.ObjectId,
    budgetId: Types.ObjectId,
  ): Promise<BudgetDocument | null> {
    const budget = this.documents.get(budgetId.toString());
    return budget?.userId.equals(userId) ? budget : null;
  }

  async createBudget(
    userId: Types.ObjectId,
    input: BudgetCreate,
    periodStart: Date,
  ): Promise<BudgetDocument> {
    const duplicate = [...this.documents.values()].some(
      (budget) =>
        budget.userId.equals(userId) &&
        budget.categoryId.toString() === input.categoryId &&
        budget.periodStart.getTime() === periodStart.getTime(),
    );
    if (duplicate) {
      throw Object.assign(new Error('duplicate budget'), { code: 11000 });
    }
    const budget = new BudgetModel({
      userId,
      categoryId: new Types.ObjectId(input.categoryId),
      periodStart,
      limitPaise: input.limitPaise,
    });
    this.documents.set(budget._id.toString(), budget);
    return budget;
  }

  async saveBudget(budget: BudgetDocument): Promise<BudgetDocument> {
    this.documents.set(budget._id.toString(), budget);
    return budget;
  }

  async deleteBudget(budget: BudgetDocument): Promise<void> {
    this.documents.delete(budget._id.toString());
  }
}

class MemoryGoalRepository implements GoalRepository {
  readonly documents = new Map<string, SavingsGoalDocument>();

  async listGoals(userId: Types.ObjectId): Promise<SavingsGoalDocument[]> {
    return [...this.documents.values()].filter((goal) =>
      goal.userId.equals(userId),
    );
  }

  async findGoal(
    userId: Types.ObjectId,
    goalId: Types.ObjectId,
  ): Promise<SavingsGoalDocument | null> {
    const goal = this.documents.get(goalId.toString());
    return goal?.userId.equals(userId) ? goal : null;
  }

  async createGoal(
    userId: Types.ObjectId,
    input: {
      name: string;
      targetPaise: number;
      targetDate?: string;
    },
  ): Promise<SavingsGoalDocument> {
    const goal = new SavingsGoalModel({
      userId,
      name: input.name,
      targetPaise: input.targetPaise,
      savedPaise: 0,
      ...(input.targetDate
        ? { targetDate: new Date(`${input.targetDate}T00:00:00.000Z`) }
        : {}),
    });
    this.documents.set(goal._id.toString(), goal);
    return goal;
  }

  async saveGoal(goal: SavingsGoalDocument): Promise<SavingsGoalDocument> {
    this.documents.set(goal._id.toString(), goal);
    return goal;
  }

  async contribute(
    userId: Types.ObjectId,
    goalId: Types.ObjectId,
    amountPaise: number,
  ): Promise<SavingsGoalDocument | null> {
    const goal = await this.findGoal(userId, goalId);
    if (!goal || goal.status === 'paused') {
      return null;
    }
    const savedPaise = (goal.savedPaise ?? 0) + amountPaise;
    if (!Number.isSafeInteger(savedPaise)) {
      return null;
    }
    goal.savedPaise = savedPaise;
    goal.status = savedPaise >= goal.targetPaise ? 'completed' : 'active';
    return goal;
  }

  async deleteGoal(goal: SavingsGoalDocument): Promise<void> {
    this.documents.delete(goal._id.toString());
  }
}

class MemoryDashboardRepository implements DashboardRepository {
  constructor(
    private readonly budgets: MemoryBudgetRepository,
    private readonly goals: MemoryGoalRepository,
  ) {}

  async getMonthlyTotals(
    userId: Types.ObjectId,
    _start: Date,
    _end: Date,
  ): Promise<MonthlyDashboardTotals> {
    if (userId.equals(ownerA)) {
      return {
        incomePaise: '0',
        expensesPaise: '15000',
        recordedTransactionCount: 2,
        expenseCategories: [{ categoryId: categoryA.toString(), amountPaise: '15000' }],
      };
    }
    return {
      incomePaise: '0',
      expensesPaise: '7000',
      recordedTransactionCount: 1,
      expenseCategories: [{ categoryId: categoryB.toString(), amountPaise: '7000' }],
    };
  }

  async listBudgets(
    userId: Types.ObjectId,
    periodStart: Date,
  ): Promise<DashboardBudgetRecord[]> {
    return [...this.budgets.documents.values()]
      .filter(
        (budget) =>
          budget.userId.equals(userId) &&
          budget.periodStart.getTime() === periodStart.getTime(),
      )
      .map((budget) => ({
        id: budget._id.toString(),
        categoryId: budget.categoryId.toString(),
        limitPaise: budget.limitPaise,
      }));
  }

  async listSavingsGoals(
    userId: Types.ObjectId,
  ): Promise<DashboardSavingsGoalRecord[]> {
    return (await this.goals.listGoals(userId)).map((goal) => ({
      id: goal._id.toString(),
      name: goal.name,
      targetPaise: goal.targetPaise,
      savedPaise: goal.savedPaise ?? 0,
      ...(goal.targetDate
        ? { targetDate: goal.targetDate.toISOString() }
        : {}),
      status: goal.status,
    }));
  }

  async listRecentTransactions(
    _userId: Types.ObjectId,
    _limit: number,
  ): Promise<DashboardTransactionRecord[]> {
    return [];
  }

  async findCategories(
    userId: Types.ObjectId,
    categoryIds: string[],
  ): Promise<DashboardCategoryRecord[]> {
    return categoryDocuments
      .filter(
        (category) =>
          category.userId.equals(userId) &&
          categoryIds.includes(category._id.toString()),
      )
      .map((category) => ({
        id: category._id.toString(),
        name: category.name,
        kind: category.kind,
        ...(category.color ? { color: category.color } : {}),
      }));
  }
}

async function startServer() {
  const budgetRepository = new MemoryBudgetRepository();
  const goalRepository = new MemoryGoalRepository();
  const dashboardRepository = new MemoryDashboardRepository(
    budgetRepository,
    goalRepository,
  );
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
    budgetRepository,
    goalRepository,
    dashboardRepository,
  }).listen(0);
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    budgetRepository,
    goalRepository,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

function auth(token = 'tokenA') {
  return { authorization: `Bearer ${token}` };
}

test('budget APIs calculate monthly progress and enforce owner/category scope', async () => {
  const server = await startServer();

  try {
    const createResponse = await fetch(`${server.baseUrl}/api/budgets`, {
      method: 'POST',
      headers: { ...auth(), 'content-type': 'application/json' },
      body: JSON.stringify({
        categoryId: categoryA.toString(),
        month: '2026-02',
        limitPaise: 10000,
      }),
    });
    assert.equal(createResponse.status, 201);
    const created = await createResponse.json();
    assert.equal(created.spentPaise, 15000);
    assert.equal(created.remainingPaise, -5000);
    assert.equal(created.overspentPaise, 5000);
    assert.equal(created.progressPercent, 150);
    assert.equal(created.isOverspent, true);

    const listResponse = await fetch(
      `${server.baseUrl}/api/budgets?month=2026-02`,
      { headers: auth() },
    );
    const listed = await listResponse.json();
    assert.equal(listed.budgets.length, 1);
    assert.equal(listed.budgets[0].id, created.id);

    const otherOwnerList = await fetch(
      `${server.baseUrl}/api/budgets?month=2026-02`,
      { headers: auth('tokenB') },
    );
    assert.deepEqual((await otherOwnerList.json()).budgets, []);

    const duplicateResponse = await fetch(`${server.baseUrl}/api/budgets`, {
      method: 'POST',
      headers: { ...auth(), 'content-type': 'application/json' },
      body: JSON.stringify({
        categoryId: categoryA.toString(),
        month: '2026-02',
        limitPaise: 20000,
      }),
    });
    assert.equal(duplicateResponse.status, 409);

    const otherCategoryResponse = await fetch(`${server.baseUrl}/api/budgets`, {
      method: 'POST',
      headers: { ...auth(), 'content-type': 'application/json' },
      body: JSON.stringify({
        categoryId: categoryB.toString(),
        month: '2026-02',
        limitPaise: 20000,
      }),
    });
    assert.equal(otherCategoryResponse.status, 404);

    const patchResponse = await fetch(
      `${server.baseUrl}/api/budgets/${created.id}`,
      {
        method: 'PATCH',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ limitPaise: 20000 }),
      },
    );
    assert.equal(patchResponse.status, 200);
    const updated = await patchResponse.json();
    assert.equal(updated.remainingPaise, 5000);
    assert.equal(updated.progressPercent, 75);
    assert.equal(updated.isOverspent, false);

    const crossOwnerPatch = await fetch(
      `${server.baseUrl}/api/budgets/${created.id}`,
      {
        method: 'PATCH',
        headers: { ...auth('tokenB'), 'content-type': 'application/json' },
        body: JSON.stringify({ limitPaise: 30000 }),
      },
    );
    assert.equal(crossOwnerPatch.status, 404);

    const invalidBody = await fetch(
      `${server.baseUrl}/api/budgets/${created.id}`,
      {
        method: 'PATCH',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ userId: ownerB.toString() }),
      },
    );
    assert.equal(invalidBody.status, 400);

    const deleteResponse = await fetch(
      `${server.baseUrl}/api/budgets/${created.id}`,
      { method: 'DELETE', headers: auth() },
    );
    assert.equal(deleteResponse.status, 204);
    const emptyList = await fetch(
      `${server.baseUrl}/api/budgets?month=2026-02`,
      { headers: auth() },
    );
    assert.deepEqual((await emptyList.json()).budgets, []);

    const unauthorized = await fetch(
      `${server.baseUrl}/api/budgets?month=2026-02`,
    );
    assert.equal(unauthorized.status, 401);
  } finally {
    await server.close();
  }
});

test('goal APIs persist contributions, allow overfunding, and protect ownership', async () => {
  const server = await startServer();

  try {
    const createResponse = await fetch(`${server.baseUrl}/api/goals`, {
      method: 'POST',
      headers: { ...auth(), 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Emergency fund',
        targetPaise: 10000,
        targetDate: '2026-12-31',
      }),
    });
    assert.equal(createResponse.status, 201);
    const created = await createResponse.json();
    assert.equal(created.savedPaise, 0);
    assert.equal(created.progressPercent, 0);
    assert.equal(created.targetDate, '2026-12-31T00:00:00.000Z');

    const firstContribution = await fetch(
      `${server.baseUrl}/api/goals/${created.id}/contributions`,
      {
        method: 'POST',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ amountPaise: 7500 }),
      },
    );
    assert.equal(firstContribution.status, 201);
    const firstResult = await firstContribution.json();
    assert.equal(firstResult.goal.savedPaise, 7500);
    assert.equal(firstResult.goal.progressPercent, 75);
    assert.deepEqual(firstResult.milestonesReached, [25, 50, 75]);

    const overfundingContribution = await fetch(
      `${server.baseUrl}/api/goals/${created.id}/contributions`,
      {
        method: 'POST',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ amountPaise: 10000 }),
      },
    );
    assert.equal(overfundingContribution.status, 201);
    const overfunded = await overfundingContribution.json();
    assert.equal(overfunded.goal.savedPaise, 17500);
    assert.equal(overfunded.goal.progressPercent, 175);
    assert.equal(overfunded.goal.status, 'completed');
    assert.deepEqual(overfunded.milestonesReached, [100]);

    const dashboard = await fetch(
      `${server.baseUrl}/api/dashboard?month=2026-02`,
      { headers: auth() },
    );
    const dashboardData = await dashboard.json();
    assert.equal(dashboardData.savingsGoals[0].savedPaise, 17500);
    assert.equal(dashboardData.savingsGoals[0].progressPercent, 175);

    const updateResponse = await fetch(
      `${server.baseUrl}/api/goals/${created.id}`,
      {
        method: 'PATCH',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Home reserve',
          targetPaise: 20000,
          targetDate: null,
        }),
      },
    );
    assert.equal(updateResponse.status, 200);
    const updated = await updateResponse.json();
    assert.equal(updated.name, 'Home reserve');
    assert.equal(updated.savedPaise, 17500);
    assert.equal(updated.progressPercent, 87.5);
    assert.equal(updated.status, 'active');
    assert.equal(updated.targetDate, undefined);

    const otherOwnerList = await fetch(`${server.baseUrl}/api/goals`, {
      headers: auth('tokenB'),
    });
    assert.deepEqual((await otherOwnerList.json()).goals, []);

    const crossOwnerContribution = await fetch(
      `${server.baseUrl}/api/goals/${created.id}/contributions`,
      {
        method: 'POST',
        headers: { ...auth('tokenB'), 'content-type': 'application/json' },
        body: JSON.stringify({ amountPaise: 100 }),
      },
    );
    assert.equal(crossOwnerContribution.status, 404);

    const invalidContribution = await fetch(
      `${server.baseUrl}/api/goals/${created.id}/contributions`,
      {
        method: 'POST',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ amountPaise: 0.5 }),
      },
    );
    assert.equal(invalidContribution.status, 400);

    const crossOwnerDelete = await fetch(
      `${server.baseUrl}/api/goals/${created.id}`,
      { method: 'DELETE', headers: auth('tokenB') },
    );
    assert.equal(crossOwnerDelete.status, 404);

    const deleteResponse = await fetch(
      `${server.baseUrl}/api/goals/${created.id}`,
      { method: 'DELETE', headers: auth() },
    );
    assert.equal(deleteResponse.status, 204);
    const emptyList = await fetch(`${server.baseUrl}/api/goals`, {
      headers: auth(),
    });
    assert.deepEqual((await emptyList.json()).goals, []);
  } finally {
    await server.close();
  }
});
