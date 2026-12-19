import {
  dashboardMonthSchema,
  type AiToolName,
  type DashboardMonth,
} from '@nemo/shared';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { ChatToolMetadata } from '../models/chat-message.model.js';
import { AppError } from '../errors/app-error.js';
import {
  calculateBudgetProgress,
  type BudgetCategoryRecord,
} from '../financial/budget-calculation-service.js';
import { monthRange } from '../financial/month-range.js';
import type { AiRepository } from './ai-repository.js';
import { detectRecurringCandidates } from '../transactions/recurring-transaction-service.js';

type ToolPayload = Record<string, unknown>;

export interface FinancialToolExecution {
  name: AiToolName;
  arguments: ToolPayload;
  result: ToolPayload;
  answer: string;
}

const noArgumentsSchema = z.object({}).strict();
const monthArgumentsSchema = z
  .object({ month: dashboardMonthSchema.nullable() })
  .strict();
const categoryArgumentsSchema = z
  .object({
    category: z.string().trim().min(1).max(80),
    month: dashboardMonthSchema.nullable(),
  })
  .strict();
const purchaseArgumentsSchema = z
  .object({
    amountRupees: z
      .string()
      .regex(/^\d{1,12}(?:\.\d{1,2})?$/, 'Enter a rupee amount with up to two decimals.'),
    month: dashboardMonthSchema.nullable(),
  })
  .strict();

const maximumSafePaise = BigInt(Number.MAX_SAFE_INTEGER);

function currentMonth(): DashboardMonth {
  return dashboardMonthSchema.parse(new Date().toISOString().slice(0, 7));
}

function parseIntegerPaise(value: string): bigint {
  if (!/^\d+$/.test(value)) {
    throw new AppError(
      500,
      'AI_FINANCIAL_DATA_INVALID',
      'A saved financial total could not be calculated.',
    );
  }
  const parsed = BigInt(value);
  if (parsed > maximumSafePaise) {
    throw new AppError(
      500,
      'AI_FINANCIAL_TOTAL_OVERFLOW',
      'A saved financial total exceeds the supported integer-paise range.',
    );
  }
  return parsed;
}

function safeNumber(value: bigint): number {
  if (value > maximumSafePaise || value < -maximumSafePaise) {
    throw new AppError(
      500,
      'AI_FINANCIAL_TOTAL_OVERFLOW',
      'A financial scenario exceeds the supported integer-paise range.',
    );
  }
  return Number(value);
}

function parseRupeesToPaise(value: string): bigint {
  const [rupeesText, paiseText = ''] = value.split('.');
  const paise = BigInt((paiseText + '00').slice(0, 2));
  const amount = BigInt(rupeesText ?? '0') * 100n + paise;
  if (amount < 1n || amount > maximumSafePaise) {
    throw new AppError(
      400,
      'AI_PURCHASE_AMOUNT_INVALID',
      'Enter a purchase amount greater than zero and within the supported range.',
    );
  }
  return amount;
}

function formatPaise(value: bigint | number): string {
  const amount = typeof value === 'number' ? BigInt(value) : value;
  const absolute = amount < 0n ? -amount : amount;
  const rupees = (absolute / 100n).toString();
  const grouped =
    rupees.length > 3
      ? `${rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${rupees.slice(-3)}`
      : rupees;
  return `${amount < 0n ? '−' : ''}₹${grouped}.${(absolute % 100n)
    .toString()
    .padStart(2, '0')}`;
}

function selectedMonth(month: DashboardMonth | null): DashboardMonth {
  return month ?? currentMonth();
}

function monthLabel(month: DashboardMonth): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year ?? 0, (monthNumber ?? 1) - 1, 1)).toLocaleDateString(
    'en-IN',
    { month: 'long', year: 'numeric', timeZone: 'UTC' },
  );
}

function categoryMap(
  categories: BudgetCategoryRecord[],
): Map<string, BudgetCategoryRecord> {
  return new Map(categories.map((category) => [category.id, category]));
}

function matchCategory(
  categoryName: string,
  categories: BudgetCategoryRecord[],
): BudgetCategoryRecord | undefined {
  const normalized = categoryName.trim().toLocaleLowerCase();
  return categories.find(
    (category) => category.name.trim().toLocaleLowerCase() === normalized,
  );
}

async function monthlyData(
  repository: AiRepository,
  userId: Types.ObjectId,
  month: DashboardMonth,
) {
  const { start, end } = monthRange(month);
  const totals = await repository.getMonthlyTotals(userId, start, end);
  return { start, end, totals };
}

function savingsPace(
  savedPaise: number,
  targetPaise: number,
  targetDate: string | undefined,
  month: DashboardMonth,
): number | null {
  if (!targetDate) {
    return null;
  }
  const targetMonth = targetDate.slice(0, 7);
  if (targetMonth < month) {
    return null;
  }
  const [currentYear, currentMonthNumber] = month.split('-').map(Number);
  const [targetYear, targetMonthNumber] = targetMonth.split('-').map(Number);
  const monthsRemaining = Math.max(
    1,
    ((targetYear ?? 0) - (currentYear ?? 0)) * 12 +
      ((targetMonthNumber ?? 1) - (currentMonthNumber ?? 1)) +
      1,
  );
  const remainingPaise = BigInt(Math.max(0, targetPaise - savedPaise));
  const months = BigInt(monthsRemaining);
  const monthlyTarget = (remainingPaise + months - 1n) / months;
  return safeNumber(monthlyTarget);
}

export async function executeFinancialTool(
  repository: AiRepository,
  userId: Types.ObjectId,
  toolName: AiToolName,
  untrustedArguments: unknown,
): Promise<FinancialToolExecution> {
  let args: ToolPayload;
  let result: ToolPayload;
  let answer: string;

  switch (toolName) {
    case 'getMonthlyIncome': {
      const parsed = monthArgumentsSchema.parse(untrustedArguments);
      const month = selectedMonth(parsed.month);
      const { totals } = await monthlyData(repository, userId, month);
      const income = parseIntegerPaise(totals.incomePaise);
      args = { month };
      result = { month, incomePaise: safeNumber(income) };
      answer = `For ${monthLabel(month)}, you’ve recorded ${formatPaise(income)} in income in Nemo. This includes only transactions saved in Nemo.`;
      break;
    }

    case 'getMonthlyExpenses': {
      const parsed = monthArgumentsSchema.parse(untrustedArguments);
      const month = selectedMonth(parsed.month);
      const { totals } = await monthlyData(repository, userId, month);
      const expenses = parseIntegerPaise(totals.expensesPaise);
      args = { month };
      result = { month, expensesPaise: safeNumber(expenses) };
      answer = `For ${monthLabel(month)}, you’ve recorded ${formatPaise(expenses)} in expenses in Nemo. This includes only transactions saved in Nemo.`;
      break;
    }

    case 'getCategorySpending': {
      const parsed = categoryArgumentsSchema.parse(untrustedArguments);
      const month = selectedMonth(parsed.month);
      const categories = await repository.listExpenseCategories(userId);
      const category = matchCategory(parsed.category, categories);
      if (!category) {
        const options = categories.map((item) => item.name);
        args = { category: parsed.category, month };
        result = {
          status: options.length ? 'clarification_required' : 'unavailable',
          requestedCategory: parsed.category,
          availableCategories: options,
        };
        answer = options.length
          ? `I couldn’t match “${parsed.category}” to an exact expense category. Your categories include ${options.join(', ')}. Which one should I use?`
          : 'There are no active expense categories in your account yet, so I can’t calculate category spending.';
        break;
      }
      const { totals } = await monthlyData(repository, userId, month);
      const spending = parseIntegerPaise(
        totals.expenseCategories.find(
          (entry) => entry.categoryId === category.id,
        )?.amountPaise ?? '0',
      );
      args = { category: category.name, month };
      result = {
        status: 'available',
        categoryId: category.id,
        categoryName: category.name,
        month,
        amountPaise: safeNumber(spending),
      };
      answer = `For ${monthLabel(month)}, you’ve recorded ${formatPaise(spending)} in ${category.name} expenses. This includes only expenses saved in Nemo.`;
      break;
    }

    case 'getRemainingBudget': {
      const parsed = categoryArgumentsSchema.parse(untrustedArguments);
      const month = selectedMonth(parsed.month);
      const categories = await repository.listExpenseCategories(userId);
      const category = matchCategory(parsed.category, categories);
      if (!category) {
        const options = categories.map((item) => item.name);
        args = { category: parsed.category, month };
        result = {
          status: 'clarification_required',
          requestedCategory: parsed.category,
          availableCategories: options,
        };
        answer = options.length
          ? `I couldn’t find an exact expense category called “${parsed.category}”. Which of these should I check: ${options.join(', ')}?`
          : 'There are no active expense categories to check for a budget.';
        break;
      }
      const { start, totals } = await monthlyData(
        repository,
        userId,
        month,
      );
      const [budgets, referencedCategories] = await Promise.all([
        repository.listBudgets(userId, start),
        repository.findCategories(
          userId,
          totals.expenseCategories.map((entry) => entry.categoryId),
        ),
      ]);
      const budget = budgets.find(
        (entry) => entry.categoryId === category.id,
      );
      args = { category: category.name, month };
      if (!budget) {
        result = {
          status: 'unavailable',
          categoryId: category.id,
          categoryName: category.name,
          month,
          reason: 'No monthly budget is saved for this category.',
        };
        answer = `There isn’t a monthly budget saved for ${category.name} in ${monthLabel(month)}.`;
        break;
      }
      const progress = calculateBudgetProgress(
        month,
        [budget],
        totals.expenseCategories,
        categoryMap(referencedCategories),
      )[0];
      if (!progress) {
        throw new AppError(
          500,
          'AI_BUDGET_CALCULATION_FAILED',
          'The requested budget could not be calculated.',
        );
      }
      result = {
        status: 'available',
        categoryId: category.id,
        categoryName: category.name,
        month,
        spentPaise: progress.spentPaise,
        limitPaise: progress.limitPaise,
        remainingPaise: progress.remainingPaise,
        overspentPaise: progress.overspentPaise,
      };
      answer = progress.isOverspent
        ? `For ${monthLabel(month)}, ${category.name} is ${formatPaise(progress.overspentPaise)} over its saved budget. Recorded spending is ${formatPaise(progress.spentPaise)} against a ${formatPaise(progress.limitPaise)} limit.`
        : `For ${monthLabel(month)}, ${formatPaise(progress.remainingPaise)} remains in your ${category.name} budget. You’ve recorded ${formatPaise(progress.spentPaise)} of ${formatPaise(progress.limitPaise)}.`;
      break;
    }

    case 'getSavingsProgress': {
      noArgumentsSchema.parse(untrustedArguments);
      const month = currentMonth();
      const goals = await repository.listSavingsGoals(userId);
      const goalResults = goals.map((goal) => {
        if (
          !Number.isSafeInteger(goal.targetPaise) ||
          goal.targetPaise < 1 ||
          !Number.isSafeInteger(goal.savedPaise) ||
          goal.savedPaise < 0
        ) {
          throw new AppError(
            500,
            'AI_SAVINGS_DATA_INVALID',
            'A savings goal amount is outside the supported integer-paise range.',
          );
        }
        const progress =
          Number(
            (BigInt(goal.savedPaise) * 10000n) / BigInt(goal.targetPaise),
          ) / 100;
        const monthlyTargetPaise = savingsPace(
          goal.savedPaise,
          goal.targetPaise,
          goal.targetDate,
          month,
        );
        return {
          id: goal.id,
          name: goal.name,
          savedPaise: goal.savedPaise,
          targetPaise: goal.targetPaise,
          progressPercent: progress,
          ...(goal.targetDate ? { targetDate: goal.targetDate } : {}),
          monthlyTargetPaise,
        };
      });
      args = {};
      result = { goals: goalResults };
      answer = goalResults.length
        ? `Your recorded savings goals: ${goalResults
            .map((goal) => {
              const pace =
                goal.monthlyTargetPaise === null
                  ? 'no monthly pace calculated'
                  : `about ${formatPaise(goal.monthlyTargetPaise)} per month to meet the target date`;
              return `${goal.name}: ${formatPaise(goal.savedPaise)} saved of ${formatPaise(goal.targetPaise)} (${goal.progressPercent}%; ${pace})`;
            })
            .join('; ')}. Monthly pace is simple arithmetic from saved progress and target dates, not an affordability assessment or guarantee.`
        : 'You don’t have a saved savings goal yet, so I can’t calculate goal progress or a target pace. You can create a goal with an amount and date in Budgets & goals.';
      break;
    }

    case 'getRecurringTransactions': {
      noArgumentsSchema.parse(untrustedArguments);
      const until = new Date();
      const from = new Date(until);
      from.setUTCDate(from.getUTCDate() - 365);
      const [transactions, categories] = await Promise.all([
        repository.listTransactionHistory(userId, from, until, 2000),
        repository.listExpenseCategories(userId),
      ]);
      const candidates = detectRecurringCandidates(transactions, categories);
      args = {};
      result = {
        status: candidates.length
          ? 'possible_patterns_found'
          : 'insufficient_evidence',
        candidates,
        disclaimer:
          'Patterns come only from saved expenses and do not confirm active subscriptions or future charges.',
      };
      answer = candidates.length
        ? `I noticed these possible recurring expense patterns in your saved history: ${candidates
            .map(
              (candidate) =>
                `${candidate.description} (${candidate.categoryName}), around ${formatPaise(candidate.typicalAmountPaise)} per ${candidate.frequency} pattern from ${candidate.occurrenceCount} observations`,
            )
            .join('; ')}. These are pattern suggestions only, not confirmed active subscriptions or future charges.`
        : 'I don’t have enough consistently spaced, similar saved expenses to suggest a recurring pattern yet. Nemo does not infer that a subscription is active or cancelled.';
      break;
    }

    case 'simulatePurchase': {
      const parsed = purchaseArgumentsSchema.parse(untrustedArguments);
      const month = selectedMonth(parsed.month);
      const purchasePaise = parseRupeesToPaise(parsed.amountRupees);
      const { totals } = await monthlyData(repository, userId, month);
      const income = parseIntegerPaise(totals.incomePaise);
      const expenses = parseIntegerPaise(totals.expensesPaise);
      const currentNet = income - expenses;
      const projectedNet = currentNet - purchasePaise;
      args = { amountRupees: parsed.amountRupees, month };
      result = {
        month,
        purchasePaise: safeNumber(purchasePaise),
        currentNetCashFlowPaise: safeNumber(currentNet),
        projectedNetCashFlowPaise: safeNumber(projectedNet),
        affordability: 'cannot_confirm',
        reason:
          'There is no verified account balance or safe-to-spend figure.',
      };
      answer = `I can’t confirm whether you can afford ${formatPaise(purchasePaise)} because Nemo has no verified account balance or safe-to-spend figure. If recorded this month, it would shift the net cash flow from ${formatPaise(currentNet)} to ${formatPaise(projectedNet)} based on saved transactions only. That’s a scenario, not a balance forecast.`;
      break;
    }

    case 'getLargestExpenses': {
      const parsed = monthArgumentsSchema.parse(untrustedArguments);
      const month = selectedMonth(parsed.month);
      const { totals } = await monthlyData(repository, userId, month);
      const categories = await repository.findCategories(
        userId,
        totals.expenseCategories.map((entry) => entry.categoryId),
      );
      const categoryById = new Map(
        categories.map((category) => [category.id, category]),
      );
      const largest = totals.expenseCategories.slice(0, 5).map((entry) => {
        const name = categoryById.get(entry.categoryId)?.name;
        if (!name) {
          throw new AppError(
            500,
            'AI_CATEGORY_UNAVAILABLE',
            'An expense category could not be loaded.',
          );
        }
        return {
          categoryId: entry.categoryId,
          categoryName: name,
          amountPaise: safeNumber(parseIntegerPaise(entry.amountPaise)),
        };
      });
      args = { month };
      result = { month, categories: largest };
      answer = largest.length
        ? `Your largest recorded expense categories for ${monthLabel(month)} are ${largest
            .map(
              (category) =>
                `${category.categoryName} (${formatPaise(category.amountPaise)})`,
            )
            .join(', ')}. These are category totals from saved expense records.`
        : `There are no saved expenses for ${monthLabel(month)} yet.`;
      break;
    }

    case 'getBudgetOverview': {
      const parsed = monthArgumentsSchema.parse(untrustedArguments);
      const month = selectedMonth(parsed.month);
      const { start, totals } = await monthlyData(
        repository,
        userId,
        month,
      );
      const budgets = await repository.listBudgets(userId, start);
      const categories = await repository.findCategories(
        userId,
        [
          ...budgets.map((budget) => budget.categoryId),
          ...totals.expenseCategories.map((entry) => entry.categoryId),
        ],
      );
      const progress = calculateBudgetProgress(
        month,
        budgets,
        totals.expenseCategories,
        categoryMap(categories),
      );
      const overspent = progress.filter((entry) => entry.isOverspent);
      args = { month };
      result = {
        month,
        budgets: progress.map((entry) => ({
          categoryId: entry.categoryId,
          categoryName: entry.categoryName,
          spentPaise: entry.spentPaise,
          limitPaise: entry.limitPaise,
          remainingPaise: entry.remainingPaise,
          overspentPaise: entry.overspentPaise,
        })),
      };
      answer = !progress.length
        ? `You don’t have monthly budgets saved for ${monthLabel(month)} yet.`
        : overspent.length
          ? `For ${monthLabel(month)}, ${overspent
              .map(
                (budget) =>
                  `${budget.categoryName} is ${formatPaise(budget.overspentPaise)} over its limit`,
              )
              .join('; ')}. Other category budgets are in progress or within their saved limits. This covers saved expenses only.`
          : `You’re within all saved category budget limits for ${monthLabel(month)} based on recorded expenses.`;
      break;
    }
  }

  return { name: toolName, arguments: args, result, answer };
}

export function toolMetadata(
  executions: FinancialToolExecution[],
): ChatToolMetadata[] {
  return executions.map((execution) => ({
    toolName: execution.name,
    arguments: execution.arguments,
    result: execution.result,
  }));
}
