import {
  dashboardQuerySchema,
  type DashboardMonth,
} from '@nemo/shared';

export interface UtcMonthRange {
  month: DashboardMonth;
  start: Date;
  end: Date;
}

export function monthRange(month?: DashboardMonth): UtcMonthRange {
  const selectedMonth = month ?? new Date().toISOString().slice(0, 7);
  const [yearText, monthText] = selectedMonth.split('-');
  const year = Number(yearText);
  const monthNumber = Number(monthText);
  const monthDate = (calendarMonth: number) => {
    const date = new Date(0);
    date.setUTCFullYear(year, calendarMonth, 1);
    date.setUTCHours(0, 0, 0, 0);
    return date;
  };
  return {
    month: selectedMonth,
    start: monthDate(monthNumber - 1),
    end: monthDate(monthNumber),
  };
}

export function parseMonthRange(query: unknown): UtcMonthRange {
  return monthRange(dashboardQuerySchema.parse(query).month);
}
