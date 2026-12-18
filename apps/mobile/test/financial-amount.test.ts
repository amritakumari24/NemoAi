import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatPaiseAmount,
  formatSignedPaiseAmount,
  paiseToRupees,
  rupeesToPaise,
} from '../src/utils/financial-amount.js';
import {
  formatCalendarDate,
  parseCalendarDate,
  transactionDateToIso,
  transactionIsoToLocalDate,
} from '../src/utils/calendar-date.js';
import {
  currentCalendarMonth,
  formatCalendarMonth,
  shiftCalendarMonth,
} from '../src/utils/calendar-month.js';

test('rupee input converts decimal strings to integer paise without floating point', () => {
  assert.equal(rupeesToPaise('123.45'), 12345);
  assert.equal(rupeesToPaise('8.5'), 850);
  assert.equal(rupeesToPaise('0.01'), 1);
  assert.equal(rupeesToPaise(''), undefined);
});

test('paise formatting preserves cents and rejects invalid rupee precision', () => {
  assert.equal(paiseToRupees(12345), '123.45');
  assert.equal(paiseToRupees(800), '8');
  assert.throws(() => rupeesToPaise('1.234'), /two decimal places/);
  assert.throws(() => rupeesToPaise('90071992547409.92'), /too large/);
});

test('display formatting groups Indian amounts without changing integer paise', () => {
  assert.equal(formatPaiseAmount(123456789), '₹12,34,567.89');
  assert.equal(formatPaiseAmount(100), '₹1.00');
  assert.equal(formatSignedPaiseAmount(-12345), '−₹123.45');
  assert.throws(() => formatPaiseAmount(-1), /nonnegative safe integer/);
});

test('calendar dates round-trip through UTC without local timezone shifts', () => {
  const date = parseCalendarDate('2026-02-28');
  assert.ok(date);
  assert.equal(formatCalendarDate(date), '2026-02-28');
  assert.equal(transactionDateToIso(date), '2026-02-28T00:00:00.000Z');
  const parsedApiDate = transactionIsoToLocalDate('2026-02-28T00:00:00.000Z');
  assert.ok(parsedApiDate);
  assert.equal(formatCalendarDate(parsedApiDate), '2026-02-28');
  assert.equal(parseCalendarDate('2026-02-30'), null);
});

test('calendar month navigation stays on the selected month without timezone drift', () => {
  assert.equal(currentCalendarMonth(new Date(2026, 0, 31)), '2026-01');
  assert.equal(shiftCalendarMonth('2026-01', -1), '2025-12');
  assert.equal(shiftCalendarMonth('2026-12', 1), '2027-01');
  assert.equal(shiftCalendarMonth('0001-01', -1), '0001-01');
  assert.equal(formatCalendarMonth('2026-12'), 'December 2026');
});
