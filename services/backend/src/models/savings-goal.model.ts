import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export type SavingsGoalStatus = 'active' | 'paused' | 'completed';

export interface SavingsGoalFields {
  userId: Types.ObjectId;
  name: string;
  targetPaise: number;
  savedPaise: number;
  targetDate?: Date;
  status: SavingsGoalStatus;
}

const savingsGoalSchema = new Schema<SavingsGoalFields>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    targetPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: 'targetPaise must be a safe integer.',
      },
    },
    savedPaise: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'savedPaise must be a nonnegative safe integer.',
      },
    },
    targetDate: { type: Date },
    status: {
      type: String,
      enum: ['active', 'paused', 'completed'],
      default: 'active',
    },
  },
  { timestamps: true, strict: 'throw' },
);

savingsGoalSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const SavingsGoalModel = getOrCreateModel<SavingsGoalFields>(
  'SavingsGoal',
  savingsGoalSchema,
);
