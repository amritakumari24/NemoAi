import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export type ChatMessageRole = 'user' | 'assistant';

export interface ChatMessageFields {
  userId: Types.ObjectId;
  sessionId: Types.ObjectId;
  role: ChatMessageRole;
  content: string;
}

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
  },
  { timestamps: true, strict: 'throw' },
);

chatMessageSchema.index({ userId: 1, sessionId: 1, createdAt: 1 });

export const ChatMessageModel = getOrCreateModel<ChatMessageFields>(
  'ChatMessage',
  chatMessageSchema,
);
