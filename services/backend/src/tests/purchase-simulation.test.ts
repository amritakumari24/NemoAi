import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import type { CategoryResponse, DashboardResponse } from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import { createPurchaseSimulationService } from '../simulator/purchase-simulation-service.js';

const userId = new Types.ObjectId('0123456789abcdef01234567');
const categoryId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const goalId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const category: CategoryResponse = {
  id: categoryId,
  name: 'Travel',
  kind: 'expense',
};

const dashboard: DashboardResponse = {
  summary: {
    month: '2026-02',
    incomePaise: 150000,
    expensesPaise: 125000,
    netCashFlowPaise: 25000,
    recordedTransactionCount: 6,
    availableBalancePaise: null,
    safeToSpendPaise: null,
    safeToSpendReason: 'No verified account balance is available.',
  },
  expenseBreakdown: [],
  budgetProgress: [
    {
      id: 'cccccccccccccccccccccccc',
      categoryId,
      categoryName: 'Travel',
      month: '2026-02',
      spentPaise: 85000,
      limitPaise: 100000,
      remainingPaise: 15000,
      overspentPaise: 0,
      isOverspent: false,
      progressPercent: 85,
    },
  ],
  savingsGoals: [
    {
      id: goalId,
      name: 'Emergency fund',
      targetPaise: 200000,
      savedPaise: 50000,
      status: 'active',
      progressPercent: 25,
    },
  ],
  recentTransactions: [],
  insight: { kind: 'no_activity' },
};

test('purchase simulation projects cash flow, budget and hypothetical goal impact only', async () => {
  const service = createPurchaseSimulationService(
    {
      getDashboard: async (requestedUserId) => {
        assert.ok(requestedUserId.equals(userId));
        return dashboard;
      },
    },
    {
      listCategories: async (requestedUserId, kind) => {
        assert.ok(requestedUserId.equals(userId));
        assert.equal(kind, 'expense');
        return { categories: [category] };
      },
    },
  );

  const result = await service.simulate(userId, {
    amountPaise: 50000,
    month: '2026-02',
    categoryId,
    goalId,
    availableFundsEstimatePaise: 100000,
    plannedGoalContributionPaise: 20000,
  });

  assert.equal(result.projectedRecordedNetCashFlowPaise, -25000);
  assert.equal(
    result.availableFundsEstimate?.afterPurchaseAndContributionPaise,
    30000,
  );
  assert.equal(result.budgetImpact?.remainingAfterPurchasePaise, -35000);
  assert.equal(result.goalImpact?.remainingToTargetAfterPaise, 130000);
  assert.match(result.assumptions[0] ?? '', /no saved financial record is changed/);
  assert.equal(dashboard.savingsGoals[0]?.savedPaise, 50000);
});

test('purchase simulation does not reveal a goal that is not in the owner dashboard', async () => {
  const service = createPurchaseSimulationService(
    { getDashboard: async () => dashboard },
    { listCategories: async () => ({ categories: [category] }) },
  );

  await assert.rejects(
    service.simulate(userId, {
      amountPaise: 1000,
      goalId: 'dddddddddddddddddddddddd',
    }),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 404 &&
      error.code === 'GOAL_NOT_FOUND',
  );
});
