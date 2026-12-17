import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export type StatementStatus = 'uploaded' | 'processing' | 'processed' | 'failed';

export interface StatementFields {
  userId: Types.ObjectId;
  originalFileName: string;
  storageObjectKey: string;
  mimeType: string;
  fileSizeBytes: number;
  status: StatementStatus;
  sha256?: string;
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
      enum: [
        'application/pdf',
        'text/csv',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ],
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
      enum: ['uploaded', 'processing', 'processed', 'failed'],
      default: 'uploaded',
    },
    sha256: { type: String, match: /^[\da-f]{64}$/i },
  },
  { timestamps: true, strict: 'throw' },
);

statementSchema.index({ userId: 1, createdAt: -1 });
statementSchema.index({ userId: 1, storageObjectKey: 1 }, { unique: true });

export const StatementModel = getOrCreateModel<StatementFields>(
  'Statement',
  statementSchema,
);
