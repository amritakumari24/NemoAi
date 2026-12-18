import type { CategoryKind } from '../models/category.model.js';

export const defaultCategories: readonly {
  name: string;
  kind: CategoryKind;
}[] = [
  { name: 'Salary', kind: 'income' },
  { name: 'Other income', kind: 'income' },
  { name: 'Food', kind: 'expense' },
  { name: 'Transport', kind: 'expense' },
  { name: 'Housing', kind: 'expense' },
  { name: 'Health', kind: 'expense' },
  { name: 'Shopping', kind: 'expense' },
  { name: 'Groceries', kind: 'expense' },
  { name: 'Utilities', kind: 'expense' },
  { name: 'Entertainment', kind: 'expense' },
  { name: 'Subscriptions', kind: 'expense' },
  { name: 'Other', kind: 'expense' },
];
