import { Types } from 'mongoose';
import {
  savingsGoalContributionResponseSchema,
  savingsGoalContributionSchema,
  savingsGoalCreateSchema,
  savingsGoalListResponseSchema,
  savingsGoalPatchSchema,
  savingsGoalResponseSchema,
  type SavingsGoalContributionResponse,
  type SavingsGoalListResponse,
  type SavingsGoalResponse,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import type { GoalRepository, SavingsGoalDocument } from './goal-repository.js';

const objectIdPattern = /^[\da-f]{24}$/i;
const milestones = [25, 50, 75, 100] as const;

function parseGoalId(id: string): Types.ObjectId {
  if (!objectIdPattern.test(id)) {
    throw new AppError(400, 'INVALID_ID', 'The savings goal ID is invalid.');
  }
  return new Types.ObjectId(id);
}

function goalNotFound(): AppError {
  return new AppError(
    404,
    'SAVINGS_GOAL_NOT_FOUND',
    'The savings goal was not found.',
  );
}

function toGoalResponse(goal: SavingsGoalDocument): SavingsGoalResponse {
  const savedPaise = goal.savedPaise ?? 0;
  if (
    !Number.isSafeInteger(goal.targetPaise) ||
    goal.targetPaise < 1 ||
    !Number.isSafeInteger(savedPaise) ||
    savedPaise < 0
  ) {
    throw new AppError(
      500,
      'SAVINGS_GOAL_DATA_INVALID',
      'A savings goal amount is outside the supported integer-paise range.',
    );
  }
  const progressBasisPoints =
    (BigInt(savedPaise) * 10000n) / BigInt(goal.targetPaise);
  return savingsGoalResponseSchema.parse({
    id: goal._id.toString(),
    name: goal.name,
    targetPaise: goal.targetPaise,
    savedPaise,
    ...(goal.targetDate
      ? { targetDate: goal.targetDate.toISOString() }
      : {}),
    status: goal.status,
    progressPercent: Number(progressBasisPoints) / 100,
  });
}

function reachedMilestones(
  previousSavedPaise: number,
  savedPaise: number,
  targetPaise: number,
): number[] {
  const previous = BigInt(previousSavedPaise) * 100n;
  const current = BigInt(savedPaise) * 100n;
  const target = BigInt(targetPaise);
  return milestones.filter((milestone) => {
    const threshold = target * BigInt(milestone);
    return previous < threshold && current >= threshold;
  });
}

export interface GoalService {
  list(userId: Types.ObjectId): Promise<SavingsGoalListResponse>;
  create(userId: Types.ObjectId, input: unknown): Promise<SavingsGoalResponse>;
  update(
    userId: Types.ObjectId,
    id: string,
    input: unknown,
  ): Promise<SavingsGoalResponse>;
  contribute(
    userId: Types.ObjectId,
    id: string,
    input: unknown,
  ): Promise<SavingsGoalContributionResponse>;
  remove(userId: Types.ObjectId, id: string): Promise<void>;
}

export function createGoalService(repository: GoalRepository): GoalService {
  return {
    async list(userId) {
      const goals = await repository.listGoals(userId);
      return savingsGoalListResponseSchema.parse({
        goals: goals.map(toGoalResponse),
      });
    },

    async create(userId, input) {
      const validated = savingsGoalCreateSchema.parse(input);
      const goal = await repository.createGoal(userId, validated);
      return toGoalResponse(goal);
    },

    async update(userId, id, input) {
      const goal = await repository.findGoal(userId, parseGoalId(id));
      if (!goal) {
        throw goalNotFound();
      }
      const validated = savingsGoalPatchSchema.parse(input);
      if (validated.name !== undefined) {
        goal.name = validated.name;
      }
      if (validated.targetPaise !== undefined) {
        goal.targetPaise = validated.targetPaise;
      }
      if (validated.targetDate === null) {
        goal.set('targetDate', null);
      } else if (validated.targetDate !== undefined) {
        goal.targetDate = new Date(`${validated.targetDate}T00:00:00.000Z`);
      }
      if (goal.status !== 'paused') {
        goal.status =
          (goal.savedPaise ?? 0) >= goal.targetPaise
            ? 'completed'
            : 'active';
      }
      return toGoalResponse(await repository.saveGoal(goal));
    },

    async contribute(userId, id, input) {
      const validated = savingsGoalContributionSchema.parse(input);
      const goalId = parseGoalId(id);
      const goal = await repository.contribute(
        userId,
        goalId,
        validated.amountPaise,
      );
      if (!goal) {
        const existingGoal = await repository.findGoal(userId, goalId);
        if (!existingGoal) {
          throw goalNotFound();
        }
        if (existingGoal.status === 'paused') {
          throw new AppError(
            409,
            'SAVINGS_GOAL_PAUSED',
            'Resume this savings goal before adding a contribution.',
          );
        }
        throw new AppError(
          422,
          'SAVINGS_TOTAL_OVERFLOW',
          'This contribution would exceed the supported integer-paise total.',
        );
      }
      const previousSavedPaise =
        (goal.savedPaise ?? 0) - validated.amountPaise;
      const milestonesReached = reachedMilestones(
        previousSavedPaise,
        goal.savedPaise,
        goal.targetPaise,
      );
      return savingsGoalContributionResponseSchema.parse({
        goal: toGoalResponse(goal),
        milestonesReached,
      });
    },

    async remove(userId, id) {
      const goal = await repository.findGoal(userId, parseGoalId(id));
      if (!goal) {
        throw goalNotFound();
      }
      await repository.deleteGoal(goal);
    },
  };
}
