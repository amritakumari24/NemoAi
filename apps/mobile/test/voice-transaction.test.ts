import assert from 'node:assert/strict';
import test from 'node:test';
import { parseVoiceTransactionTranscript } from '../src/utils/voice-transaction.js';

test('voice transaction parser identifies rupee expense and cleans the note', () => {
  assert.deepEqual(
    parseVoiceTransactionTranscript('I spent ₹1,234.50 on groceries'),
    {
      ok: true,
      kind: 'expense',
      amountPaise: 123450,
      description: 'groceries',
    },
  );
});

test('voice transaction parser identifies income without saving anything', () => {
  assert.deepEqual(
    parseVoiceTransactionTranscript('Received 25000 salary'),
    {
      ok: true,
      kind: 'income',
      amountPaise: 2_500_000,
      description: '',
    },
  );
});

test('voice transaction parser rejects ambiguous and unsupported amounts', () => {
  assert.deepEqual(parseVoiceTransactionTranscript('500 for groceries'), {
    ok: false,
    reason: 'kind',
  });
  assert.deepEqual(parseVoiceTransactionTranscript('spent 12.345 on food'), {
    ok: false,
    reason: 'amount',
  });
});
