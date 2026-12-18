import { Types, type HydratedDocument } from 'mongoose';
import type { SavingsGoalCreate } from '@nemo/shared';
import {
  SavingsGoalModel,
  type SavingsGoalFields,
} from '../models/savings-goal.model.js';

export type SavingsGoalDocument = HydratedDocument<SavingsGoalFields>;

export interface GoalRepository {
  listGoals(userId: Types.ObjectId): Promise<SavingsGoalDocument[]>;
  findGoal(
    userId: Types.ObjectId,
    goalId: Types.ObjectId,
  ): Promise<SavingsGoalDocument | null>;
  createGoal(
    userId: Types.ObjectId,
    input: SavingsGoalCreate,
  ): Promise<SavingsGoalDocument>;
  saveGoal(goal: SavingsGoalDocument): Promise<SavingsGoalDocument>;
  contribute(
    userId: Types.ObjectId,
    goalId: Types.ObjectId,
    amountPaise: number,
  ): Promise<SavingsGoalDocument | null>;
  deleteGoal(goal: SavingsGoalDocument): Promise<void>;
}

const maximumSafePaise = Number.MAX_SAFE_INTEGER;

export const mongoGoalRepository: GoalRepository = {
  listGoals(userId) {
    return SavingsGoalModel.find({ userId })
      .sort({ status: 1, targetDate: 1, _id: 1 })
      .exec();
  },

  findGoal(userId, goalId) {
    return SavingsGoalModel.findOne({ _id: goalId, userId }).exec();
  },

  createGoal(userId, input) {
    return new SavingsGoalModel({
      userId,
      name: input.name,
      targetPaise: input.targetPaise,
      savedPaise: 0,
      ...(input.targetDate
        ? { targetDate: new Date(`${input.targetDate}T00:00:00.000Z`) }
        : {}),
    }).save();
  },

  saveGoal: (goal) => goal.save(),

  contribute(userId, goalId, amountPaise) {
    return SavingsGoalModel.findOneAndUpdate(
      {
        _id: goalId,
        userId,
        status: { $ne: 'paused' },
        $expr: {
          $lte: [
            {
              $add: [
                { $ifNull: ['$savedPaise', 0] },
                amountPaise,
              ],
            },
            maximumSafePaise,
          ],
        },
      },
      [
        {
          $set: {
            savedPaise: {
              $add: [{ $ifNull: ['$savedPaise', 0] }, amountPaise],
            },
          },
        },
        {
          $set: {
            status: {
              $cond: [
                { $gte: ['$savedPaise', '$targetPaise'] },
                'completed',
                'active',
              ],
            },
          },
        },
      ],
      { new: true },
    ).exec();
  },

  async deleteGoal(goal) {
    await goal.deleteOne();
  },
};
