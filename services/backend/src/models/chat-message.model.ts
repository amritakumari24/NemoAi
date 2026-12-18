import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export type ChatMessageRole = 'user' | 'assistant';

export interface ChatToolMetadata {
  toolName:
    | 'getMonthlyIncome'
    | 'getMonthlyExpenses'
    | 'getCategorySpending'
    | 'getRemainingBudget'
    | 'getSavingsProgress'
    | 'getRecurringTransactions'
    | 'simulatePurchase'
    | 'getLargestExpenses'
    | 'getBudgetOverview';
  arguments: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface ChatMessageFields {
  userId: Types.ObjectId;
  sessionId: Types.ObjectId;
  role: ChatMessageRole;
  content: string;
  toolMetadata?: ChatToolMetadata[];
  createdAt: Date;
  updatedAt: Date;
}

const chatToolMetadataSchema = new Schema<ChatToolMetadata>(
  {
    toolName: {
      type: String,
      required: true,
      enum: [
        'getMonthlyIncome',
        'getMonthlyExpenses',
        'getCategorySpending',
        'getRemainingBudget',
        'getSavingsProgress',
        'getRecurringTransactions',
        'simulatePurchase',
        'getLargestExpenses',
        'getBudgetOverview',
      ],
    },
    arguments: { type: Schema.Types.Mixed, required: true },
    result: { type: Schema.Types.Mixed, required: true },
  },
  { _id: false, strict: 'throw' },
);

const chatMessageSchema = new Schema<ChatMessageFields>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: 'ChatSession',
      required: true,
      immutable: true,
    },
    role: { type: String, required: true, enum: ['user', 'assistant'] },
    content: { type: String, required: true, minlength: 1, maxlength: 16_000 },
    toolMetadata: { type: [chatToolMetadataSchema], default: undefined },
  },
  { timestamps: true, strict: 'throw' },
);

chatMessageSchema.index({ userId: 1, sessionId: 1, createdAt: 1 });

export const ChatMessageModel = getOrCreateModel<ChatMessageFields>(
  'ChatMessage',
  chatMessageSchema,
);
