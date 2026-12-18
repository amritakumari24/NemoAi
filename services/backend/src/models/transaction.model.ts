import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export type TransactionKind = 'income' | 'expense';

export interface TransactionFields {
  userId: Types.ObjectId;
  categoryId: Types.ObjectId;
  kind: TransactionKind;
  amountPaise: number;
  transactionDate: Date;
  description: string;
  statementId?: Types.ObjectId;
  statementTransactionId?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const transactionSchema = new Schema<TransactionFields>(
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
    kind: { type: String, required: true, enum: ['income', 'expense'] },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: 'amountPaise must be a safe integer.',
      },
    },
    transactionDate: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    statementId: { type: Schema.Types.ObjectId, ref: 'Statement' },
    statementTransactionId: {
      type: Schema.Types.ObjectId,
      ref: 'StatementExtractedTransaction',
      immutable: true,
    },
  },
  { timestamps: true, strict: 'throw' },
);

transactionSchema.index({ userId: 1, transactionDate: -1 });
transactionSchema.index({ userId: 1, categoryId: 1, transactionDate: -1 });
transactionSchema.index(
  { statementTransactionId: 1 },
  {
    unique: true,
    sparse: true,
  },
);

export const TransactionModel = getOrCreateModel<TransactionFields>(
  'Transaction',
  transactionSchema,
);
