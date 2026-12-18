import { Schema, Types } from 'mongoose';
import type { StatementReviewStatus, TransactionKind } from '@nemo/shared';
import { getOrCreateModel } from './model-cache.js';

export interface StatementExtractedTransactionFields {
  userId: Types.ObjectId;
  statementId: Types.ObjectId;
  transactionDate: Date;
  amountPaise: number;
  description: string;
  kind: TransactionKind;
  categoryId?: Types.ObjectId | null;
  suggestedCategoryId?: Types.ObjectId;
  status: StatementReviewStatus;
  possibleDuplicate: boolean;
  importedTransactionId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const statementExtractedTransactionSchema =
  new Schema<StatementExtractedTransactionFields>(
    {
      userId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        immutable: true,
      },
      statementId: {
        type: Schema.Types.ObjectId,
        ref: 'Statement',
        required: true,
        immutable: true,
      },
      transactionDate: { type: Date, required: true },
      amountPaise: {
        type: Number,
        required: true,
        min: 1,
        validate: {
          validator: Number.isSafeInteger,
          message: 'amountPaise must be a positive safe integer.',
        },
      },
      description: { type: String, required: true, trim: true, maxlength: 500 },
      kind: { type: String, required: true, enum: ['income', 'expense'] },
      categoryId: { type: Schema.Types.ObjectId, ref: 'Category' },
      suggestedCategoryId: { type: Schema.Types.ObjectId, ref: 'Category' },
      status: {
        type: String,
        enum: ['pending', 'confirmed', 'rejected', 'imported'],
        default: 'pending',
      },
      possibleDuplicate: { type: Boolean, required: true, default: false },
      importedTransactionId: { type: Schema.Types.ObjectId, ref: 'Transaction' },
    },
    { timestamps: true, strict: 'throw' },
  );

statementExtractedTransactionSchema.index({
  userId: 1,
  statementId: 1,
  status: 1,
  transactionDate: -1,
});
statementExtractedTransactionSchema.index(
  { importedTransactionId: 1 },
  {
    unique: true,
    sparse: true,
  },
);

export const StatementExtractedTransactionModel =
  getOrCreateModel<StatementExtractedTransactionFields>(
    'StatementExtractedTransaction',
    statementExtractedTransactionSchema,
  );
