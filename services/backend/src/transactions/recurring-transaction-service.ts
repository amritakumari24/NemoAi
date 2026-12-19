import type { Types } from 'mongoose';
import {
  recurringTransactionsResponseSchema,
  type RecurringTransactionCandidate,
  type RecurringTransactionsResponse,
} from '@nemo/shared';
import type { TransactionRepository } from './transaction-repository.js';
import type { TransactionService } from './transaction-service.js';

const historyDays = 365;
const historyLimit = 2000;
const minimumOccurrences = 3;
const millisecondsPerDay = 86_400_000;

interface DailyOccurrence {
  date: Date;
  amountPaise: number;
  description: string;
}

export interface RecurringTransactionRecord {
  categoryId: string;
  kind: 'income' | 'expense';
  amountPaise: number;
  transactionDate: Date;
  description: string;
}

function normalizedDescription(description: string): string {
  return description
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b\d+\b/g, ' ')
    .replace(/[^\p{L}]+/gu, ' ')
    .trim();
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const lower = sorted[middle - 1];
  const upper = sorted[middle];
  if (sorted.length % 2 === 0 && lower !== undefined && upper !== undefined) {
    return Number((BigInt(lower) + BigInt(upper) + 1n) / 2n);
  }
  return sorted[middle] ?? 0;
}

function dailyOccurrences(
  transactions: RecurringTransactionRecord[],
): Map<string, DailyOccurrence[]> {
  const groups = new Map<string, Map<string, DailyOccurrence>>();
  for (const transaction of transactions) {
    if (transaction.kind !== 'expense') {
      continue;
    }
    const normalized = normalizedDescription(transaction.description);
    if (!normalized) {
      continue;
    }
    const day = transaction.transactionDate.toISOString().slice(0, 10);
    const key = `${transaction.categoryId}:${normalized}`;
    let occurrencesByDay = groups.get(key);
    if (!occurrencesByDay) {
      occurrencesByDay = new Map();
      groups.set(key, occurrencesByDay);
    }
    const existing = occurrencesByDay.get(day);
    if (existing) {
      const combinedAmount = existing.amountPaise + transaction.amountPaise;
      if (!Number.isSafeInteger(combinedAmount)) {
        continue;
      }
      existing.amountPaise = combinedAmount;
    } else {
      occurrencesByDay.set(day, {
        date: transaction.transactionDate,
        amountPaise: transaction.amountPaise,
        description: transaction.description,
      });
    }
  }
  return new Map(
    [...groups].map(([key, days]) => [
      key,
      [...days.values()].sort(
        (left, right) => left.date.getTime() - right.date.getTime(),
      ),
    ]),
  );
}

function candidateFrequency(intervals: number[]): 'weekly' | 'monthly' | null {
  const middleInterval = median(intervals);
  const isWeekly = middleInterval >= 6 && middleInterval <= 8;
  const isMonthly = middleInterval >= 25 && middleInterval <= 35;
  if (!isWeekly && !isMonthly) {
    return null;
  }
  const maximumDeviation = isWeekly ? 2 : 7;
  return intervals.every(
    (interval) => Math.abs(interval - middleInterval) <= maximumDeviation,
  )
    ? isWeekly
      ? 'weekly'
      : 'monthly'
    : null;
}

export function detectRecurringCandidates(
  transactions: RecurringTransactionRecord[],
  categories: Array<{ id: string; name: string }>,
): RecurringTransactionCandidate[] {
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  const candidates: RecurringTransactionCandidate[] = [];

  for (const [key, occurrences] of dailyOccurrences(transactions)) {
    if (occurrences.length < minimumOccurrences) {
      continue;
    }
    const intervals = occurrences.slice(1).map((occurrence, index) => {
      const previous = occurrences[index];
      return previous
        ? Math.round(
            (occurrence.date.getTime() - previous.date.getTime()) /
              millisecondsPerDay,
          )
        : 0;
    });
    const frequency = candidateFrequency(intervals);
    if (!frequency) {
      continue;
    }
    const categoryId = key.slice(0, key.indexOf(':'));
    const categoryName = categoryNames.get(categoryId);
    const first = occurrences[0];
    const last = occurrences.at(-1);
    if (!categoryName || !first || !last) {
      continue;
    }
    const typicalAmountPaise = median(
      occurrences.map((occurrence) => occurrence.amountPaise),
    );
    const amounts = occurrences.map((occurrence) => occurrence.amountPaise);
    const amountRangePaise =
      BigInt(Math.max(...amounts)) - BigInt(Math.min(...amounts));
    if (
      !Number.isSafeInteger(typicalAmountPaise) ||
      typicalAmountPaise < 1 ||
      amountRangePaise * 10n > BigInt(typicalAmountPaise)
    ) {
      continue;
    }
    candidates.push({
      categoryId,
      categoryName,
      description: first.description,
      frequency,
      occurrenceCount: occurrences.length,
      typicalAmountPaise,
      averageIntervalDays:
        intervals.reduce((total, interval) => total + interval, 0) /
        intervals.length,
      firstObservedAt: first.date.toISOString(),
      lastObservedAt: last.date.toISOString(),
    });
  }

  return candidates
    .sort((left, right) =>
      right.lastObservedAt.localeCompare(left.lastObservedAt),
    )
    .slice(0, 20);
}

export interface RecurringTransactionService {
  list(userId: Types.ObjectId): Promise<RecurringTransactionsResponse>;
}

export function createRecurringTransactionService(
  repository: TransactionRepository,
  transactionService: TransactionService,
): RecurringTransactionService {
  return {
    async list(userId) {
      const until = new Date();
      const from = new Date(until);
      from.setUTCDate(from.getUTCDate() - historyDays);
      const [transactions, { categories }] = await Promise.all([
        repository.listTransactionHistory(userId, from, until, historyLimit),
        transactionService.listCategories(userId, 'expense'),
      ]);
      return recurringTransactionsResponseSchema.parse({
        candidates: detectRecurringCandidates(
          transactions.map((transaction) => ({
            categoryId: transaction.categoryId.toString(),
            kind: transaction.kind,
            amountPaise: transaction.amountPaise,
            transactionDate: transaction.transactionDate,
            description: transaction.description,
          })),
          categories,
        ),
        disclaimer:
          'These are possible patterns in saved expenses, not confirmed subscriptions or active payments. Review the transactions before drawing conclusions.',
      });
    },
  };
}
