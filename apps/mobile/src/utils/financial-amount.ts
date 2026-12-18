export function rupeesToPaise(value: string): number | undefined {
  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(normalized);
  if (!match) {
    throw new Error('Enter an amount with at most two decimal places.');
  }

  const rupees = BigInt(match[1] ?? '0');
  const paise = BigInt((match[2] ?? '').padEnd(2, '0') || '0');
  const amount = rupees * 100n + paise;
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('This amount is too large.');
  }
  return Number(amount);
}

export function paiseToRupees(value: number | undefined): string {
  if (value === undefined) {
    return '';
  }
  const amount = BigInt(value);
  const rupees = amount / 100n;
  const paise = amount % 100n;
  return paise === 0n
    ? rupees.toString()
    : `${rupees}.${paise.toString().padStart(2, '0')}`;
}

export function formatPaiseAmount(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError('Amount must be a nonnegative safe integer in paise.');
  }

  const amount = BigInt(value);
  const rupees = (amount / 100n).toString();
  const groupedRupees =
    rupees.length > 3
      ? `${rupees
          .slice(0, -3)
          .replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${rupees.slice(-3)}`
      : rupees;
  const paise = (amount % 100n).toString().padStart(2, '0');
  return `₹${groupedRupees}.${paise}`;
}

export function formatSignedPaiseAmount(value: number): string {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('Amount must be a safe integer in paise.');
  }
  const sign = value < 0 ? '−' : '';
  return `${sign}${formatPaiseAmount(Math.abs(value))}`;
}
