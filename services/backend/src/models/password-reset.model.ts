import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

interface PasswordResetFields {
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
}

const passwordResetSchema = new Schema<PasswordResetFields>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    tokenHash: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: true, strict: 'throw' },
);
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PasswordResetModel = getOrCreateModel<PasswordResetFields>('PasswordReset', passwordResetSchema);
