import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export interface BudgetFields {
  userId: Types.ObjectId;
  categoryId: Types.ObjectId;
  periodStart: Date;
  limitPaise: number;
}

const budgetSchema = new Schema<BudgetFields>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    periodStart: {
      type: Date,
      required: true,
      validate: {
        validator: (date: Date) => date.getUTCDate() === 1,
        message: 'periodStart must be the first day of a month in UTC.',
      },
    },
    limitPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: 'limitPaise must be a safe integer.',
      },
    },
  },
  { timestamps: true, strict: 'throw' },
);

budgetSchema.index(
  { userId: 1, categoryId: 1, periodStart: 1 },
  { unique: true },
);

export const BudgetModel = getOrCreateModel<BudgetFields>('Budget', budgetSchema);
