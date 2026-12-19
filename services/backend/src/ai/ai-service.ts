import {
  aiChatMessageSchema,
  aiChatRequestSchema,
  aiChatResponseSchema,
  aiConversationListResponseSchema,
  aiConversationResponseSchema,
  type AiChatMessage,
  type AiConversationListResponse,
  type AiConversationResponse,
  type AiChatResponse,
} from '@nemo/shared';
import { Types } from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from '../errors/app-error.js';
import type { ChatToolMetadata } from '../models/chat-message.model.js';
import type { AiRepository, ChatMessageDocument } from './ai-repository.js';
import { executeFinancialTool, toolMetadata } from './financial-tools.js';
import type { AiToolRouter } from './openai-tool-router.js';

const objectIdPattern = /^[\da-f]{24}$/i;
const contextMessageLimit = 12;

function parseConversationId(id: string): Types.ObjectId {
  if (!objectIdPattern.test(id)) {
    throw new AppError(400, 'INVALID_ID', 'The conversation ID is invalid.');
  }
  return new Types.ObjectId(id);
}

function conversationNotFound(): AppError {
  return new AppError(404, 'CONVERSATION_NOT_FOUND', 'The conversation was not found.');
}

function titleFromMessage(message: string): string {
  const title = message.replace(/\s+/g, ' ').trim();
  return title.length > 117 ? `${title.slice(0, 117).trimEnd()}…` : title;
}

function toMessage(message: ChatMessageDocument): AiChatMessage {
  const metadata = message.toolMetadata as ChatToolMetadata[] | undefined;
  return aiChatMessageSchema.parse({
    id: message._id.toString(),
    role: message.role,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    ...(metadata?.length
      ? { toolNames: metadata.map((entry) => entry.toolName) }
      : {}),
  });
}

function safeClarification(text: string | undefined): string | null {
  const normalized = text?.trim();
  if (
    !normalized ||
    normalized.length > 300 ||
    !/^[A-Z][^.!?\d₹$€£]{1,298}\?$/i.test(normalized)
  ) {
    return null;
  }
  return normalized;
}

function fallbackClarification(): string {
  return 'I can check recorded monthly income, expenses, category spending, budgets, savings progress, possible expense patterns, or simulate a purchase. What would you like to look at?';
}

function modelUnavailable(error: unknown): AppError {
  console.error(
    'Nemo AI request failed:',
    error instanceof Error ? error.name : 'Unknown provider error',
  );
  return new AppError(
    502,
    'AI_PROVIDER_UNAVAILABLE',
    'Nemo could not reach the AI service. Please try again.',
  );
}

function invalidModelToolArguments(): AppError {
  return new AppError(
    502,
    'AI_TOOL_ARGUMENTS_INVALID',
    'Nemo could not interpret that request safely. Please rephrase it.',
  );
}

export interface AiService {
  chat(userId: Types.ObjectId, input: unknown): Promise<AiChatResponse>;
  listConversations(userId: Types.ObjectId): Promise<AiConversationListResponse>;
  getConversation(
    userId: Types.ObjectId,
    id: string,
  ): Promise<AiConversationResponse>;
  deleteConversation(userId: Types.ObjectId, id: string): Promise<void>;
}

export function createAiService(
  repository: AiRepository,
  toolRouter: AiToolRouter | null,
): AiService {
  return {
    async chat(userId, input) {
      if (!toolRouter) {
        throw new AppError(
          503,
          'AI_NOT_CONFIGURED',
          'Nemo AI is not configured yet. Ask an administrator to configure the backend AI service.',
        );
      }

      const request = aiChatRequestSchema.parse(input);
      const sessionId = request.conversationId
        ? parseConversationId(request.conversationId)
        : null;
      const session = sessionId
        ? await repository.findConversation(userId, sessionId)
        : null;
      if (sessionId && !session) {
        throw conversationNotFound();
      }

      const previousMessages = session
        ? await repository.listMessages(userId, session._id, 100)
        : [];
      const history = previousMessages
        .slice(-contextMessageLimit)
        .filter((message) => message.role === 'user')
        .map((message) => ({
          role: message.role,
          content: message.content.slice(0, 4000),
        }));
      history.push({ role: 'user', content: request.message });

      let selection;
      try {
        selection = await toolRouter.routeQuestion(
          history,
          new Date().toISOString().slice(0, 7),
        );
      } catch (error) {
        throw modelUnavailable(error);
      }

      if (selection.toolCalls.length > 4) {
        throw invalidModelToolArguments();
      }

      let answer: string;
      let metadata: ChatToolMetadata[] = [];
      if (selection.toolCalls.length) {
        try {
          const executions = [];
          for (const call of selection.toolCalls) {
            const parsedArguments: unknown = JSON.parse(call.arguments);
            executions.push(
              await executeFinancialTool(
                repository,
                userId,
                call.name,
                parsedArguments,
              ),
            );
          }
          answer = executions.map((execution) => execution.answer).join('\n\n');
          metadata = toolMetadata(executions);
        } catch (error) {
          if (error instanceof ZodError || error instanceof SyntaxError) {
            throw invalidModelToolArguments();
          }
          if (error instanceof AppError && error.statusCode === 400) {
            throw invalidModelToolArguments();
          }
          throw error;
        }
      } else {
        answer = safeClarification(selection.clarification) ?? fallbackClarification();
      }

      const title = session?.title ?? titleFromMessage(request.message);
      const savedSession =
        session ??
        (await repository.createConversation(userId, title));
      if (session) {
        session.updatedAt = new Date();
        await repository.saveConversation(session);
      }

      const userMessage = await repository.createMessage(
        userId,
        savedSession._id,
        'user',
        request.message,
      );
      const assistantMessage = await repository.createMessage(
        userId,
        savedSession._id,
        'assistant',
        answer,
        metadata.length ? metadata : undefined,
      );

      return aiChatResponseSchema.parse({
        conversationId: savedSession._id.toString(),
        title,
        userMessage: toMessage(userMessage),
        assistantMessage: toMessage(assistantMessage),
      });
    },

    async listConversations(userId) {
      const conversations = await repository.listConversations(userId);
      return aiConversationListResponseSchema.parse({
        conversations: conversations.map((conversation) => ({
          id: conversation._id.toString(),
          title: conversation.title,
          updatedAt: conversation.updatedAt.toISOString(),
        })),
      });
    },

    async getConversation(userId, id) {
      const session = await repository.findConversation(
        userId,
        parseConversationId(id),
      );
      if (!session) {
        throw conversationNotFound();
      }
      const messages = await repository.listMessages(userId, session._id, 100);
      return aiConversationResponseSchema.parse({
        id: session._id.toString(),
        title: session.title,
        updatedAt: session.updatedAt.toISOString(),
        messages: messages.map(toMessage),
      });
    },

    async deleteConversation(userId, id) {
      const sessionId = parseConversationId(id);
      const session = await repository.findConversation(userId, sessionId);
      if (!session) {
        throw conversationNotFound();
      }
      await repository.deleteConversation(userId, sessionId);
    },
  };
}
