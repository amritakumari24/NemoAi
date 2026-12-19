import { Types } from 'mongoose';
import {
  notificationPreferencesPatchSchema,
  notificationPreferencesResponseSchema,
  type NotificationPreferences,
} from '@nemo/shared';
import type {
  NotificationPreferenceDocument,
  NotificationPreferenceRepository,
} from './notification-preference-repository.js';

function toPreferences(
  document: NotificationPreferenceDocument,
): NotificationPreferences {
  return {
    localNotificationsEnabled: document.localNotificationsEnabled,
    budgetReminders: document.budgetAlerts,
    savingsReminders: document.savingsReminders,
    spendingAlerts: document.spendingAlerts,
    monthlySummary: document.monthlySummary,
  };
}

export interface NotificationPreferenceService {
  get(userId: Types.ObjectId): Promise<{ preferences: NotificationPreferences }>;
  update(
    userId: Types.ObjectId,
    input: unknown,
  ): Promise<{ preferences: NotificationPreferences }>;
}

export function createNotificationPreferenceService(
  repository: NotificationPreferenceRepository,
): NotificationPreferenceService {
  return {
    async get(userId) {
      return notificationPreferencesResponseSchema.parse({
        preferences: toPreferences(await repository.getOrCreate(userId)),
      });
    },

    async update(userId, input) {
      const patch = notificationPreferencesPatchSchema.parse(input);
      const repositoryPatch = {
        ...(patch.budgetReminders !== undefined
          ? { budgetAlerts: patch.budgetReminders }
          : {}),
        ...(patch.monthlySummary !== undefined
          ? { monthlySummary: patch.monthlySummary }
          : {}),
        ...(patch.localNotificationsEnabled !== undefined
          ? { localNotificationsEnabled: patch.localNotificationsEnabled }
          : {}),
        ...(patch.savingsReminders !== undefined
          ? { savingsReminders: patch.savingsReminders }
          : {}),
        ...(patch.spendingAlerts !== undefined
          ? { spendingAlerts: patch.spendingAlerts }
          : {}),
      };
      return notificationPreferencesResponseSchema.parse({
        preferences: toPreferences(
          await repository.update(userId, repositoryPatch),
        ),
      });
    },
  };
}
