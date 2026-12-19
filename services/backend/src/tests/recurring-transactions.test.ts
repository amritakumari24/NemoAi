import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectRecurringCandidates,
  type RecurringTransactionRecord,
} from '../transactions/recurring-transaction-service.js';

const categoryId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const categories = [{ id: categoryId, name: 'Subscriptions' }];

function record(
  date: string,
  overrides: Partial<RecurringTransactionRecord> = {},
): RecurringTransactionRecord {
  return {
    categoryId,
    kind: 'expense',
    amountPaise: 12500,
    transactionDate: new Date(date),
    description: 'Stream Service 123',
    ...overrides,
  };
}

test('recurring detection reports a possible pattern with observation evidence', () => {
  const candidates = detectRecurringCandidates(
    [
      record('2026-01-01T00:00:00.000Z'),
      record('2026-01-29T00:00:00.000Z', { description: 'Stream Service 456' }),
      record('2026-02-26T00:00:00.000Z'),
    ],
    categories,
  );

  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0], {
    categoryId,
    categoryName: 'Subscriptions',
    description: 'Stream Service 123',
    frequency: 'monthly',
    occurrenceCount: 3,
    typicalAmountPaise: 12500,
    averageIntervalDays: 28,
    firstObservedAt: '2026-01-01T00:00:00.000Z',
    lastObservedAt: '2026-02-26T00:00:00.000Z',
  });
  assert.equal('active' in (candidates[0] ?? {}), false);
});

test('recurring detection excludes income and irregular or unowned categories', () => {
  const candidates = detectRecurringCandidates(
    [
      record('2026-01-01T00:00:00.000Z', { kind: 'income' }),
      record('2026-01-29T00:00:00.000Z', { kind: 'income' }),
      record('2026-02-26T00:00:00.000Z', { kind: 'income' }),
      record('2026-01-01T00:00:00.000Z', {
        categoryId: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      }),
      record('2026-01-29T00:00:00.000Z', {
        categoryId: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      }),
      record('2026-02-26T00:00:00.000Z', {
        categoryId: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      }),
      record('2026-01-01T00:00:00.000Z'),
      record('2026-02-12T00:00:00.000Z'),
      record('2026-03-26T00:00:00.000Z'),
      record('2026-01-01T00:00:00.000Z', { description: 'Variable charge' }),
      record('2026-01-29T00:00:00.000Z', {
        description: 'Variable charge',
        amountPaise: 20000,
      }),
      record('2026-02-26T00:00:00.000Z', { description: 'Variable charge' }),
    ],
    categories,
  );
  assert.deepEqual(candidates, []);
});
