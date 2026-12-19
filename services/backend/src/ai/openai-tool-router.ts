import OpenAI from 'openai';
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from 'openai/resources/chat/completions';
import { aiToolNameSchema, type AiToolName } from '@nemo/shared';
import type { AppEnvironment } from '../config/env.js';

export interface AiHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface SelectedToolCall {
  name: AiToolName;
  arguments: string;
}

export interface ToolSelection {
  toolCalls: SelectedToolCall[];
  clarification?: string;
}

export interface AiToolRouter {
  routeQuestion(
    history: AiHistoryItem[],
    currentMonth: string,
  ): Promise<ToolSelection>;
}

const noArguments = {
  type: 'object',
  properties: {},
  required: [],
  additionalProperties: false,
};

const monthArguments = {
  type: 'object',
  properties: {
    month: {
      type: ['string', 'null'],
      description: 'Calendar month in YYYY-MM format, or null for the current month.',
      pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
    },
  },
  required: ['month'],
  additionalProperties: false,
};

const categoryArguments = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      description: 'The exact user-owned expense category name to inspect.',
    },
    month: {
      type: ['string', 'null'],
      description: 'Calendar month in YYYY-MM format, or null for the current month.',
      pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
    },
  },
  required: ['category', 'month'],
  additionalProperties: false,
};

const purchaseArguments = {
  type: 'object',
  properties: {
    amountRupees: {
      type: 'string',
      description: 'The purchase amount exactly as rupees, with at most two decimals.',
      pattern: '^\\d{1,12}(?:\\.\\d{1,2})?$',
    },
    month: {
      type: ['string', 'null'],
      description: 'Calendar month in YYYY-MM format, or null for the current month.',
      pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
    },
  },
  required: ['amountRupees', 'month'],
  additionalProperties: false,
};

const financialTools: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'getMonthlyIncome',
      description: 'Read the authenticated user’s saved income total for a calendar month.',
      strict: true,
      parameters: monthArguments,
    },
  },
  {
    type: 'function',
    function: {
      name: 'getMonthlyExpenses',
      description: 'Read the authenticated user’s saved expense total for a calendar month.',
      strict: true,
      parameters: monthArguments,
    },
  },
  {
    type: 'function',
    function: {
      name: 'getCategorySpending',
      description: 'Read recorded spending for one exact user-owned expense category.',
      strict: true,
      parameters: categoryArguments,
    },
  },
  {
    type: 'function',
    function: {
      name: 'getRemainingBudget',
      description: 'Read remaining or overspent amount for one exact category budget.',
      strict: true,
      parameters: categoryArguments,
    },
  },
  {
    type: 'function',
    function: {
      name: 'getSavingsProgress',
      description: 'Read saved progress and, where possible, simple monthly goal pace.',
      strict: true,
      parameters: noArguments,
    },
  },
  {
    type: 'function',
    function: {
      name: 'getRecurringTransactions',
      description:
        'Find possible recurring expense patterns from owner-scoped saved history. Do not claim a pattern is an active subscription.',
      strict: true,
      parameters: noArguments,
    },
  },
  {
    type: 'function',
    function: {
      name: 'simulatePurchase',
      description:
        'Simulate the effect of a purchase on recorded monthly cash flow. Never claim affordability.',
      strict: true,
      parameters: purchaseArguments,
    },
  },
  {
    type: 'function',
    function: {
      name: 'getLargestExpenses',
      description: 'Read the largest recorded expense categories for a month.',
      strict: true,
      parameters: monthArguments,
    },
  },
  {
    type: 'function',
    function: {
      name: 'getBudgetOverview',
      description: 'Read all saved monthly category budgets and identify overspending.',
      strict: true,
      parameters: monthArguments,
    },
  },
];

const systemPrompt = `You are Nemo, a concise and friendly personal-finance assistant. The current UTC month is provided below. Use only the available read-only tools for financial facts. Never invent or estimate transactions, balances, financial figures, recurring payments, or affordability. Do not describe a possible expense pattern as an active subscription, cancelled service, or future charge. Do not claim a purchase is affordable; a verified bank balance and safe-to-spend value are unavailable. For purchase questions, ask for the amount if missing, otherwise use simulatePurchase. Use the exact saved category name if known; if category intent is ambiguous, ask one short clarifying question instead of guessing. For “how much should I save,” use saved goal targets and explain that any monthly pace is simple arithmetic, not a recommendation or guarantee. Never modify a financial record or make a transaction. If a financial request is unclear or unsupported, return one concise clarification question without a financial figure. When selecting a month, use YYYY-MM or null for the current month. Call only a relevant listed tool; do not answer financial questions from memory.`;

export function createOpenAiToolRouter(
  environment: AppEnvironment,
): AiToolRouter | null {
  const apiKey = environment.OPENAI_API_KEY;
  if (!apiKey) {
    return null;
  }
  const client = new OpenAI({ apiKey });
  const model = environment.OPENAI_MODEL ?? 'gpt-4o-mini';

  return {
    async routeQuestion(history, currentMonth) {
      const messages: ChatCompletionMessageParam[] = [
        {
          role: 'system',
          content: `${systemPrompt}\nCurrent UTC month: ${currentMonth}.`,
        },
        ...history,
      ];
      const completion = await client.chat.completions.create({
        model,
        messages,
        tools: financialTools,
        tool_choice: 'auto',
        max_completion_tokens: 350,
      });
      const choice = completion.choices[0];
      if (!choice) {
        return { toolCalls: [] };
      }
      const toolCalls = (choice.message.tool_calls ?? [])
        .filter((call) => call.type === 'function')
        .map((call) => ({
          name: aiToolNameSchema.parse(call.function.name),
          arguments: call.function.arguments,
        }));
      return {
        toolCalls,
        ...(choice.message.content
          ? { clarification: choice.message.content }
          : {}),
      };
    },
  };
}

export { financialTools };
