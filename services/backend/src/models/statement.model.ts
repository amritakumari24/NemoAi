import { Schema, Types } from 'mongoose';
import type { StatementStatus } from '@nemo/shared';
import { getOrCreateModel } from './model-cache.js';

export interface StatementFields {
  userId: Types.ObjectId;
  originalFileName: string;
  storageObjectKey: string;
  mimeType: string;
  fileSizeBytes: number;
  status: StatementStatus;
  sha256?: string;
  pageCount?: number;
  ocrUsed?: boolean;
  errorCode?: string;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const statementSchema = new Schema<StatementFields>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    originalFileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    storageObjectKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 512,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ['application/pdf'],
    },
    fileSizeBytes: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: 'fileSizeBytes must be a safe integer.',
      },
    },
    status: {
      type: String,
      enum: ['uploaded', 'processing', 'review_required', 'completed', 'failed'],
      default: 'uploaded',
    },
    sha256: { type: String, match: /^[\da-f]{64}$/i },
    pageCount: { type: Number, min: 1, max: 50 },
    ocrUsed: { type: Boolean, default: false },
    errorCode: { type: String, trim: true, maxlength: 80 },
    errorMessage: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true, strict: 'throw' },
);

statementSchema.index({ userId: 1, createdAt: -1 });
statementSchema.index({ userId: 1, storageObjectKey: 1 }, { unique: true });

export const StatementModel = getOrCreateModel<StatementFields>(
  'Statement',
  statementSchema,
);
