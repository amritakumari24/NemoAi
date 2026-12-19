import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export interface AuthSessionFields {
  userId: Types.ObjectId;
  expiresAt: Date;
  revokedAt?: Date;
  createdAt?: Date;
}

const authSessionSchema = new Schema<AuthSessionFields>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' },
);

authSessionSchema.index({ userId: 1, expiresAt: 1 });
authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthSessionModel = getOrCreateModel<AuthSessionFields>(
  'AuthSession',
  authSessionSchema,
);
