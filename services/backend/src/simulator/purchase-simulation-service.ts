import type { Types } from 'mongoose';
import {
  purchaseSimulationRequestSchema,
  purchaseSimulationResponseSchema,
  type PurchaseSimulationRequest,
  type PurchaseSimulationResponse,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import type { DashboardService } from '../dashboard/dashboard-service.js';
import { monthRange } from '../financial/month-range.js';
import type { TransactionService } from '../transactions/transaction-service.js';

function subtractPaise(left: number, right: number): number {
  const result = left - right;
  if (!Number.isSafeInteger(result)) {
    throw new AppError(
      422,
      'SIMULATION_AMOUNT_TOO_LARGE',
      'These amounts are too large to simulate safely.',
    );
  }
  return result;
}

function remainingPaise(target: number, saved: number): number {
  return Math.max(0, target - saved);
}

export interface PurchaseSimulationService {
  simulate(
    userId: Types.ObjectId,
    input: unknown,
  ): Promise<PurchaseSimulationResponse>;
}

export function createPurchaseSimulationService(
  dashboardService: Pick<DashboardService, 'getDashboard'>,
  transactionService: Pick<TransactionService, 'listCategories'>,
): PurchaseSimulationService {
  return {
    async simulate(userId, input) {
      const request: PurchaseSimulationRequest =
        purchaseSimulationRequestSchema.parse(input);
      const month = monthRange(request.month).month;
      const [dashboard, categories] = await Promise.all([
        dashboardService.getDashboard(userId, { month }),
        request.categoryId
          ? transactionService.listCategories(userId, 'expense')
          : Promise.resolve({ categories: [] }),
      ]);

      const netCashFlowPaise = dashboard.summary.netCashFlowPaise;
      const proposedNetCashFlowPaise = subtractPaise(
        netCashFlowPaise,
        request.amountPaise,
      );

      let budgetImpact: PurchaseSimulationResponse['budgetImpact'] = null;
      if (request.categoryId) {
        const category = categories.categories.find(
          (item) => item.id === request.categoryId,
        );
        if (!category) {
          throw new AppError(
            404,
            'CATEGORY_NOT_FOUND',
            'Choose an expense category available to your account.',
          );
        }
        const progress = dashboard.budgetProgress.find(
          (item) => item.categoryId === request.categoryId,
        );
        if (progress) {
          budgetImpact = {
            categoryId: category.id,
            categoryName: category.name,
            spentPaise: progress.spentPaise,
            limitPaise: progress.limitPaise,
            remainingBeforePurchasePaise: progress.remainingPaise,
            remainingAfterPurchasePaise: subtractPaise(
              progress.remainingPaise,
              request.amountPaise,
            ),
          };
        }
      }

      let goalImpact: PurchaseSimulationResponse['goalImpact'] = null;
      if (request.goalId) {
        const goal = dashboard.savingsGoals.find(
          (item) => item.id === request.goalId,
        );
        if (!goal) {
          throw new AppError(
            404,
            'GOAL_NOT_FOUND',
            'The selected savings goal was not found.',
          );
        }
        const remainingToTargetBeforePaise = remainingPaise(
          goal.targetPaise,
          goal.savedPaise,
        );
        goalImpact = {
          goalId: goal.id,
          goalName: goal.name,
          savedPaise: goal.savedPaise,
          targetPaise: goal.targetPaise,
          remainingToTargetBeforePaise,
          plannedContributionPaise: request.plannedGoalContributionPaise,
          remainingToTargetAfterPaise:
            request.plannedGoalContributionPaise >=
            remainingToTargetBeforePaise
              ? 0
              : remainingToTargetBeforePaise -
                request.plannedGoalContributionPaise,
        };
      }

      const availableFundsEstimate = request.availableFundsEstimatePaise ===
        undefined
        ? null
        : {
            startingPaise: request.availableFundsEstimatePaise,
            afterPurchaseAndContributionPaise: subtractPaise(
              subtractPaise(
                request.availableFundsEstimatePaise,
                request.amountPaise,
              ),
              request.plannedGoalContributionPaise,
            ),
          };

      return purchaseSimulationResponseSchema.parse({
        month,
        amountPaise: request.amountPaise,
        recordedNetCashFlowPaise: netCashFlowPaise,
        projectedRecordedNetCashFlowPaise: proposedNetCashFlowPaise,
        availableFundsEstimate,
        budgetImpact,
        goalImpact,
        assumptions: [
          `The projection subtracts the proposed purchase from recorded net cash flow for ${month}; no saved financial record is changed.`,
          'A funds estimate is not verified against a bank account.',
          'A planned goal contribution is hypothetical and is not saved to the goal.',
        ],
      });
    },
  };
}
