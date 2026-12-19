import { Types, type HydratedDocument } from 'mongoose';
import {
  NotificationPreferenceModel,
  type NotificationPreferenceFields,
} from '../models/notification-preference.model.js';

export type NotificationPreferenceDocument =
  HydratedDocument<NotificationPreferenceFields>;

export type NotificationPreferencePatch = Partial<
  Pick<
    NotificationPreferenceFields,
    | 'budgetAlerts'
    | 'monthlySummary'
    | 'localNotificationsEnabled'
    | 'savingsReminders'
    | 'spendingAlerts'
  >
>;

export interface NotificationPreferenceRepository {
  getOrCreate(
    userId: Types.ObjectId,
  ): Promise<NotificationPreferenceDocument>;
  update(
    userId: Types.ObjectId,
    patch: NotificationPreferencePatch,
  ): Promise<NotificationPreferenceDocument>;
}

export const mongoNotificationPreferenceRepository: NotificationPreferenceRepository =
  {
    async getOrCreate(userId) {
      const preference =
        await NotificationPreferenceModel.findOneAndUpdate(
          { userId },
          { $setOnInsert: { userId } },
          { new: true, upsert: true, runValidators: true },
        ).exec();
      if (!preference) {
        throw new Error('Notification preferences could not be loaded.');
      }
      return preference;
    },

    async update(userId, patch) {
      const preference =
        await NotificationPreferenceModel.findOneAndUpdate(
          { userId },
          { $set: patch, $setOnInsert: { userId } },
          {
            new: true,
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
          },
        ).exec();
      if (!preference) {
        throw new Error('Notification preferences could not be saved.');
      }
      return preference;
    },
  };
