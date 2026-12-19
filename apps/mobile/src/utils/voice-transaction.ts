import { rupeesToPaise } from './financial-amount';

export type VoiceTransactionParseResult =
  | {
      ok: true;
      kind: 'income' | 'expense';
      amountPaise: number;
      description: string;
    }
  | { ok: false; reason: 'kind' | 'amount' };

const amountPattern =
  /(?<![\d.])(?:₹|INR\s*|Rs\.?\s*)?((?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?)(?:\s*(?:rupees?|INR|Rs\.?))?(?![\d.]|\.\d)/i;

const incomePattern = /\b(?:income|received|earned|salary|paycheck)\b/i;
const expensePattern = /\b(?:expense|spent|paid|purchase|bought)\b/i;

export function parseVoiceTransactionTranscript(
  transcript: string,
): VoiceTransactionParseResult {
  const isIncome = incomePattern.test(transcript);
  const isExpense = expensePattern.test(transcript);
  if (isIncome === isExpense) {
    return { ok: false, reason: 'kind' };
  }

  const amountMatch = amountPattern.exec(transcript);
  const amountText = amountMatch?.[1];
  if (!amountMatch || !amountText) {
    return { ok: false, reason: 'amount' };
  }

  let amountPaise: number;
  try {
    amountPaise = rupeesToPaise(amountText.replaceAll(',', '')) ?? 0;
  } catch {
    return { ok: false, reason: 'amount' };
  }
  if (amountPaise < 1) {
    return { ok: false, reason: 'amount' };
  }

  const withoutAmount =
    transcript.slice(0, amountMatch.index) +
    transcript.slice(amountMatch.index + amountMatch[0].length);
  const description = withoutAmount
    .replace(
      /\b(?:i|income|received|earned|salary|paycheck|expense|spent|paid|purchase|bought|rupees?|rupee|rs\.?|inr|on|at|for|from|of)\b/gi,
      ' ',
    )
    .replace(/[.,;:!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);

  return {
    ok: true,
    kind: isIncome ? 'income' : 'expense',
    amountPaise,
    description,
  };
}
