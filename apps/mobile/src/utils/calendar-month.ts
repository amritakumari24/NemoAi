import type { DashboardMonth } from '@nemo/shared';

export function currentCalendarMonth(date = new Date()): DashboardMonth {
  const year = date.getFullYear().toString().padStart(4, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  return `${year}-${month}`;
}

export function shiftCalendarMonth(
  value: DashboardMonth,
  offset: number,
): DashboardMonth {
  if (!Number.isInteger(offset)) {
    return value;
  }
  const [yearText, monthText] = value.split('-');
  const monthIndex = Number(yearText) * 12 + Number(monthText) - 1 + offset;
  const year = Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  if (year < 1 || year > 9999) {
    return value;
  }
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}`;
}

export function formatCalendarMonth(value: DashboardMonth): string {
  const [year, month] = value.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year ?? 0, (month ?? 1) - 1, 1);
  date.setUTCHours(0, 0, 0, 0);
  return date.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
