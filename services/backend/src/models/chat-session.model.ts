import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export interface ChatSessionFields {
  userId: Types.ObjectId;
  title: string;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const chatSessionSchema = new Schema<ChatSessionFields>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    title: { type: String, trim: true, maxlength: 120, default: 'New chat' },
    archivedAt: { type: Date },
  },
  { timestamps: true, strict: 'throw' },
);

chatSessionSchema.index({ userId: 1, updatedAt: -1 });

export const ChatSessionModel = getOrCreateModel<ChatSessionFields>(
  'ChatSession',
  chatSessionSchema,
);
