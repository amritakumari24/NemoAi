import { Types, type HydratedDocument } from 'mongoose';
import { ChatMessageModel, type ChatMessageFields } from '../models/chat-message.model.js';
import { ChatSessionModel, type ChatSessionFields } from '../models/chat-session.model.js';
import { CategoryModel } from '../models/category.model.js';
import type { DashboardCategoryRecord, DashboardRepository } from '../dashboard/dashboard-repository.js';
import { mongoDashboardRepository } from '../dashboard/dashboard-repository.js';

export type ChatSessionDocument = HydratedDocument<ChatSessionFields>;
export type ChatMessageDocument = HydratedDocument<ChatMessageFields>;

export interface AiRepository extends DashboardRepository {
  listExpenseCategories(userId: Types.ObjectId): Promise<DashboardCategoryRecord[]>;
  listConversations(userId: Types.ObjectId): Promise<ChatSessionDocument[]>;
  findConversation(
    userId: Types.ObjectId,
    sessionId: Types.ObjectId,
  ): Promise<ChatSessionDocument | null>;
  createConversation(
    userId: Types.ObjectId,
    title: string,
  ): Promise<ChatSessionDocument>;
  saveConversation(session: ChatSessionDocument): Promise<ChatSessionDocument>;
  listMessages(
    userId: Types.ObjectId,
    sessionId: Types.ObjectId,
    limit: number,
  ): Promise<ChatMessageDocument[]>;
  createMessage(
    userId: Types.ObjectId,
    sessionId: Types.ObjectId,
    role: 'user' | 'assistant',
    content: string,
    toolMetadata?: ChatMessageFields['toolMetadata'],
  ): Promise<ChatMessageDocument>;
  deleteConversation(
    userId: Types.ObjectId,
    sessionId: Types.ObjectId,
  ): Promise<void>;
}

export const mongoAiRepository: AiRepository = {
  ...mongoDashboardRepository,

  async listExpenseCategories(userId) {
    const categories = await CategoryModel.find({
      userId,
      kind: 'expense',
      isArchived: false,
    })
      .select({ name: 1, kind: 1, color: 1 })
      .sort({ name: 1 })
      .exec();
    return categories.map((category) => ({
      id: category._id.toString(),
      name: category.name,
      kind: category.kind,
      ...(category.color ? { color: category.color } : {}),
    }));
  },

  listConversations(userId) {
    return ChatSessionModel.find({ userId, archivedAt: { $exists: false } })
      .sort({ updatedAt: -1, _id: -1 })
      .limit(50)
      .exec();
  },

  findConversation(userId, sessionId) {
    return ChatSessionModel.findOne({
      _id: sessionId,
      userId,
      archivedAt: { $exists: false },
    }).exec();
  },

  createConversation(userId, title) {
    return new ChatSessionModel({ userId, title }).save();
  },

  saveConversation: (session) => session.save(),

  async listMessages(userId, sessionId, limit) {
    const messages = await ChatMessageModel.find({ userId, sessionId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .exec();
    return messages.reverse();
  },

  createMessage(userId, sessionId, role, content, toolMetadata) {
    return new ChatMessageModel({
      userId,
      sessionId,
      role,
      content,
      ...(toolMetadata ? { toolMetadata } : {}),
    }).save();
  },

  async deleteConversation(userId, sessionId) {
    await ChatMessageModel.deleteMany({ userId, sessionId }).exec();
    await ChatSessionModel.deleteOne({ _id: sessionId, userId }).exec();
  },
};
