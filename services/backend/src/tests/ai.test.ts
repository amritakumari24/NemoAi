import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import type {
  AuthenticatedUser,
  VerifiedIdentity,
} from '../auth/types.js';
import type { AppEnvironment } from '../config/env.js';
import type {
  DashboardBudgetRecord,
  DashboardCategoryRecord,
  DashboardSavingsGoalRecord,
  DashboardTransactionRecord,
  MonthlyDashboardTotals,
} from '../dashboard/dashboard-repository.js';
import {
  ChatMessageModel,
  ChatSessionModel,
} from '../models/index.js';
import type {
  AiRepository,
  ChatMessageDocument,
  ChatSessionDocument,
} from '../ai/ai-repository.js';
import type { RecurringTransactionRecord } from '../transactions/recurring-transaction-service.js';
import type {
  AiHistoryItem,
  AiToolRouter,
  SelectedToolCall,
  ToolSelection,
} from '../ai/openai-tool-router.js';

const environment: AppEnvironment = {
  NODE_ENV: 'test',
  PORT: 4000,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/nemoai-test',
  AUTH_JWT_SECRET: 'test-secret-with-at-least-thirty-two-characters',
  SMTP_PORT: 587,
  PASSWORD_RESET_URL: 'nemoai://reset-password',
  CORS_ORIGIN: 'http://localhost:8081',
};
const identityA: VerifiedIdentity = {
  id: '98be0f66-f20e-4e16-a4cf-019e66e91fda',
  email: 'person-a@example.com',
  userMetadata: {},
};
const identityB: VerifiedIdentity = {
  id: 'fe2f218c-ed6d-437c-a32a-3ca4a0560a0c',
  email: 'person-b@example.com',
  userMetadata: {},
};
const ownerA = new Types.ObjectId('0123456789abcdef01234567');
const ownerB = new Types.ObjectId('fedcba987654321001234567');
const groceriesCategoryId = new Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa');
const rentCategoryId = new Types.ObjectId('bbbbbbbbbbbbbbbbbbbbbbbb');
const categoryBId = new Types.ObjectId('cccccccccccccccccccccccc');
const savingsGoalDeadline = new Date(
  Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 3, 1),
).toISOString();
const profiles = new Map<string, AuthenticatedUser>([
  [
    identityA.id,
    {
      userId: ownerA,
      email: identityA.email ?? 'person-a@example.com',
      displayName: 'Person A',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ],
  [
    identityB.id,
    {
      userId: ownerB,
      email: identityB.email ?? 'person-b@example.com',
      displayName: 'Person B',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ],
]);

const ownerACategories: DashboardCategoryRecord[] = [
  {
    id: groceriesCategoryId.toString(),
    name: 'Groceries',
    kind: 'expense',
  },
  { id: rentCategoryId.toString(), name: 'Rent', kind: 'expense' },
];

class MemoryAiRepository implements AiRepository {
  readonly sessions = new Map<string, ChatSessionDocument>();
  readonly messages = new Map<string, ChatMessageDocument>();

  async getMonthlyTotals(
    userId: Types.ObjectId,
    _start: Date,
    _end: Date,
  ): Promise<MonthlyDashboardTotals> {
    if (userId.equals(ownerA)) {
      return {
        incomePaise: '400000',
        expensesPaise: '125000',
        recordedTransactionCount: 3,
        expenseCategories: [
          { categoryId: groceriesCategoryId.toString(), amountPaise: '90000' },
          { categoryId: rentCategoryId.toString(), amountPaise: '35000' },
        ],
      };
    }
    return {
      incomePaise: '0',
      expensesPaise: '0',
      recordedTransactionCount: 0,
      expenseCategories: [],
    };
  }

  async listBudgets(
    userId: Types.ObjectId,
    _periodStart: Date,
  ): Promise<DashboardBudgetRecord[]> {
    return userId.equals(ownerA)
      ? [
          {
            id: 'dddddddddddddddddddddddd',
            categoryId: groceriesCategoryId.toString(),
            limitPaise: 100000,
          },
        ]
      : [];
  }

  async listSavingsGoals(
    userId: Types.ObjectId,
  ): Promise<DashboardSavingsGoalRecord[]> {
    return userId.equals(ownerA)
      ? [
          {
            id: 'eeeeeeeeeeeeeeeeeeeeeeee',
            name: 'Emergency fund',
            targetPaise: 500000,
            savedPaise: 100000,
            targetDate: savingsGoalDeadline,
            status: 'active',
          },
        ]
      : [];
  }

  async listRecentTransactions(
    _userId: Types.ObjectId,
    _limit: number,
  ): Promise<DashboardTransactionRecord[]> {
    return [];
  }

  async findCategories(
    userId: Types.ObjectId,
    categoryIds: string[],
  ): Promise<DashboardCategoryRecord[]> {
    const categories = userId.equals(ownerA)
      ? ownerACategories
      : [
          {
            id: categoryBId.toString(),
            name: 'Dining',
            kind: 'expense' as const,
          },
        ];
    return categories.filter((category) => categoryIds.includes(category.id));
  }

  async listExpenseCategories(
    userId: Types.ObjectId,
  ): Promise<DashboardCategoryRecord[]> {
    return this.findCategories(
      userId,
      userId.equals(ownerA)
        ? ownerACategories.map((category) => category.id)
        : [categoryBId.toString()],
    );
  }

  async listTransactionHistory(
    userId: Types.ObjectId,
    from: Date,
    until: Date,
    limit: number,
  ): Promise<RecurringTransactionRecord[]> {
    if (!userId.equals(ownerA)) {
      return [];
    }
    return [84, 56, 28]
      .map((daysAgo) => {
        const transactionDate = new Date();
        transactionDate.setUTCDate(transactionDate.getUTCDate() - daysAgo);
        transactionDate.setUTCHours(12, 0, 0, 0);
        return {
          categoryId: groceriesCategoryId.toString(),
          kind: 'expense' as const,
          amountPaise: 9500,
          transactionDate,
          description: 'Video plan',
        };
      })
      .filter(
        (transaction) =>
          transaction.transactionDate >= from &&
          transaction.transactionDate < until,
      )
      .slice(0, limit);
  }

  async listConversations(
    userId: Types.ObjectId,
  ): Promise<ChatSessionDocument[]> {
    return [...this.sessions.values()]
      .filter((session) => session.userId.equals(userId))
      .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
  }

  async findConversation(
    userId: Types.ObjectId,
    sessionId: Types.ObjectId,
  ): Promise<ChatSessionDocument | null> {
    const session = this.sessions.get(sessionId.toString());
    return session?.userId.equals(userId) ? session : null;
  }

  async createConversation(
    userId: Types.ObjectId,
    title: string,
  ): Promise<ChatSessionDocument> {
    const now = new Date();
    const session = ChatSessionModel.hydrate({
      _id: new Types.ObjectId(),
      userId,
      title,
      createdAt: now,
      updatedAt: now,
    });
    this.sessions.set(session._id.toString(), session);
    return session;
  }

  async saveConversation(
    session: ChatSessionDocument,
  ): Promise<ChatSessionDocument> {
    this.sessions.set(session._id.toString(), session);
    return session;
  }

  async listMessages(
    userId: Types.ObjectId,
    sessionId: Types.ObjectId,
    limit: number,
  ): Promise<ChatMessageDocument[]> {
    return [...this.messages.values()]
      .filter(
        (message) =>
          message.userId.equals(userId) &&
          message.sessionId.equals(sessionId),
      )
      .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())
      .slice(-limit);
  }

  async createMessage(
    userId: Types.ObjectId,
    sessionId: Types.ObjectId,
    role: 'user' | 'assistant',
    content: string,
    toolMetadata?: ChatMessageDocument['toolMetadata'],
  ): Promise<ChatMessageDocument> {
    const message = ChatMessageModel.hydrate({
      _id: new Types.ObjectId(),
      userId,
      sessionId,
      role,
      content,
      ...(toolMetadata ? { toolMetadata } : {}),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.messages.set(message._id.toString(), message);
    return message;
  }

  async deleteConversation(
    userId: Types.ObjectId,
    sessionId: Types.ObjectId,
  ): Promise<void> {
    for (const [id, message] of this.messages) {
      if (
        message.userId.equals(userId) &&
        message.sessionId.equals(sessionId)
      ) {
        this.messages.delete(id);
      }
    }
    const session = this.sessions.get(sessionId.toString());
    if (session?.userId.equals(userId)) {
      this.sessions.delete(sessionId.toString());
    }
  }
}

class FakeAiToolRouter implements AiToolRouter {
  readonly receivedHistory: AiHistoryItem[][] = [];
  readonly overrides = new Map<string, ToolSelection>();

  async routeQuestion(
    history: AiHistoryItem[],
    _currentMonth: string,
  ): Promise<ToolSelection> {
    this.receivedHistory.push(history);
    const question = history.at(-1)?.content.toLowerCase() ?? '';
    const override = this.overrides.get(question);
    if (override) {
      return override;
    }
    let call: SelectedToolCall;
    if (question.includes('recurring')) {
      call = { name: 'getRecurringTransactions', arguments: '{}' };
    } else if (question.includes('afford') || question.includes('purchase')) {
      call = {
        name: 'simulatePurchase',
        arguments: JSON.stringify({ amountRupees: '500', month: null }),
      };
    } else if (question.includes('budget')) {
      call = {
        name: 'getRemainingBudget',
        arguments: JSON.stringify({ category: 'Groceries', month: null }),
      };
    } else if (question.includes('goal') || question.includes('save')) {
      call = { name: 'getSavingsProgress', arguments: '{}' };
    } else if (question.includes('groceries') || question.includes('food')) {
      call = {
        name: 'getCategorySpending',
        arguments: JSON.stringify({ category: 'Groceries', month: null }),
      };
    } else if (question.includes('most') || question.includes('largest')) {
      call = {
        name: 'getLargestExpenses',
        arguments: JSON.stringify({ month: null }),
      };
    } else if (question.includes('income')) {
      call = {
        name: 'getMonthlyIncome',
        arguments: JSON.stringify({ month: null }),
      };
    } else {
      call = {
        name: 'getMonthlyExpenses',
        arguments: JSON.stringify({ month: null }),
      };
    }
    return { toolCalls: [call] };
  }
}

async function startServer(
  repository: MemoryAiRepository,
  router: AiToolRouter,
) {
  const server = createApp(environment, {
    verifyAccessToken: async (token) => {
      if (token === 'tokenA') {
        return identityA;
      }
      if (token === 'tokenB') {
        return identityB;
      }
      throw new Error('Invalid test token.');
    },
    resolveProfile: async (identity) => {
      const profile = profiles.get(identity.id);
      if (!profile) {
        throw new Error('Unknown test identity.');
      }
      return profile;
    },
    aiRepository: repository,
    aiToolRouter: router,
  }).listen(0);
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

function headers(token = 'tokenA'): HeadersInit {
  return { authorization: `Bearer ${token}` };
}

test('AI chat answers from owner-scoped calculations and persists conversation history', async () => {
  const repository = new MemoryAiRepository();
  const router = new FakeAiToolRouter();
  const server = await startServer(repository, router);

  try {
    const chatResponse = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'How much did I spend this month?' }),
    });
    assert.equal(chatResponse.status, 201);
    const chat = await chatResponse.json();
    assert.match(chat.assistantMessage.content, /₹1,250\.00/);
    assert.match(chat.assistantMessage.content, /saved in Nemo/);
    assert.deepEqual(chat.assistantMessage.toolNames, ['getMonthlyExpenses']);
    assert.equal(repository.messages.size, 2);

    const followUpResponse = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({
        message: 'What about groceries?',
        conversationId: chat.conversationId,
      }),
    });
    assert.equal(followUpResponse.status, 201);
    const followUp = await followUpResponse.json();
    assert.match(followUp.assistantMessage.content, /₹900\.00/);
    assert.ok(
      router.receivedHistory[1]?.some(
        (item) =>
          item.role === 'user' &&
          item.content === 'How much did I spend this month?',
      ),
      'the prior user question is retained as conversation context',
    );
    assert.ok(
      router.receivedHistory[1]?.every(
        (item) => !item.content.includes('₹1,250.00'),
      ),
      'previous financial answers are not forwarded to the AI provider',
    );

    const detailResponse = await fetch(
      `${server.baseUrl}/api/ai/conversations/${chat.conversationId}`,
      { headers: headers() },
    );
    assert.equal(detailResponse.status, 200);
    const detail = await detailResponse.json();
    assert.equal(detail.messages.length, 4);
    assert.deepEqual(detail.messages[3].toolNames, ['getCategorySpending']);

    const listResponse = await fetch(
      `${server.baseUrl}/api/ai/conversations`,
      { headers: headers() },
    );
    assert.equal((await listResponse.json()).conversations.length, 1);

    const otherOwnerList = await fetch(
      `${server.baseUrl}/api/ai/conversations`,
      { headers: headers('tokenB') },
    );
    assert.deepEqual((await otherOwnerList.json()).conversations, []);

    const crossOwnerRead = await fetch(
      `${server.baseUrl}/api/ai/conversations/${chat.conversationId}`,
      { headers: headers('tokenB') },
    );
    assert.equal(crossOwnerRead.status, 404);

    const crossOwnerDelete = await fetch(
      `${server.baseUrl}/api/ai/conversations/${chat.conversationId}`,
      { method: 'DELETE', headers: headers('tokenB') },
    );
    assert.equal(crossOwnerDelete.status, 404);

    const deleteResponse = await fetch(
      `${server.baseUrl}/api/ai/conversations/${chat.conversationId}`,
      { method: 'DELETE', headers: headers() },
    );
    assert.equal(deleteResponse.status, 204);
    assert.equal(repository.messages.size, 0);

    const unauthorized = await fetch(`${server.baseUrl}/api/ai/conversations`);
    assert.equal(unauthorized.status, 401);
  } finally {
    await server.close();
  }
});

test('AI financial tools report budget, savings pace, purchase uncertainty, and evidence-based recurrence candidates', async () => {
  const repository = new MemoryAiRepository();
  const router = new FakeAiToolRouter();
  const server = await startServer(repository, router);

  try {
    const budget = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'How much budget is left?' }),
    });
    assert.match((await budget.json()).assistantMessage.content, /₹100\.00 remains/);

    const savings = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'How much should I save?' }),
    });
    const savingsResult = await savings.json();
    assert.match(savingsResult.assistantMessage.content, /simple arithmetic/);
    assert.match(savingsResult.assistantMessage.content, /₹1,000\.00 per month/);

    const purchase = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Can I afford this purchase?' }),
    });
    const purchaseResult = await purchase.json();
    assert.match(purchaseResult.assistantMessage.content, /can’t confirm/);
    assert.match(purchaseResult.assistantMessage.content, /₹500\.00/);
    assert.match(purchaseResult.assistantMessage.content, /₹2,250\.00/);

    const recurring = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'What recurring transactions do I have?' }),
    });
    const recurringResult = await recurring.json();
    assert.match(
      recurringResult.assistantMessage.content,
      /possible recurring expense patterns/,
    );
    assert.match(
      recurringResult.assistantMessage.content,
      /not confirmed active subscriptions/,
    );

    const noRecurringEvidence = await fetch(
      `${server.baseUrl}/api/ai/chat`,
      {
        method: 'POST',
        headers: { ...headers('tokenB'), 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'What recurring transactions do I have?',
        }),
      },
    );
    assert.match(
      (await noRecurringEvidence.json()).assistantMessage.content,
      /don’t have enough consistently spaced/,
    );

    const categories = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Where does most of my money go?' }),
    });
    assert.match((await categories.json()).assistantMessage.content, /Groceries/);

    const emptyAccount = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers('tokenB'), 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Where does most of my money go?' }),
    });
    const emptyAccountResult = await emptyAccount.json();
    assert.match(
      emptyAccountResult.assistantMessage.content,
      /There are no saved expenses/,
    );
    assert.doesNotMatch(emptyAccountResult.assistantMessage.content, /Groceries/);
  } finally {
    await server.close();
  }
});

test('AI rejects invalid requests and unsafe model tool arguments; disabled AI returns a clear service error', async () => {
  const repository = new MemoryAiRepository();
  const router = new FakeAiToolRouter();
  router.overrides.set('purchase', {
    toolCalls: [
      {
        name: 'simulatePurchase',
        arguments: JSON.stringify({ amountRupees: '5.999', month: null }),
      },
    ],
  });
  const server = await startServer(repository, router);

  try {
    const invalidRequest = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: '  ', userId: ownerB.toString() }),
    });
    assert.equal(invalidRequest.status, 400);

    const invalidModelArguments = await fetch(`${server.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'purchase' }),
    });
    assert.equal(invalidModelArguments.status, 502);

    const noAiServer = createApp(environment, {
      verifyAccessToken: async () => identityA,
      resolveProfile: async () => profiles.get(identityA.id)!,
      aiRepository: repository,
    }).listen(0);
    await once(noAiServer, 'listening');
    const address = noAiServer.address() as AddressInfo;
    try {
      const unavailable = await fetch(
        `http://127.0.0.1:${address.port}/api/ai/chat`,
        {
          method: 'POST',
          headers: { ...headers(), 'content-type': 'application/json' },
          body: JSON.stringify({ message: 'How much did I spend?' }),
        },
      );
      assert.equal(unavailable.status, 503);
      assert.equal(
        (await unavailable.json()).error.code,
        'AI_NOT_CONFIGURED',
      );
    } finally {
      await new Promise<void>((resolve, reject) => {
        noAiServer.close((error) => (error ? reject(error) : resolve()));
      });
    }
  } finally {
    await server.close();
  }
});
