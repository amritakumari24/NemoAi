import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export interface NotificationPreferenceFields {
  userId: Types.ObjectId;
  budgetAlerts: boolean;
  transactionAlerts: boolean;
  monthlySummary: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
  localNotificationsEnabled: boolean;
  savingsReminders: boolean;
  spendingAlerts: boolean;
}

const notificationPreferenceSchema =
  new Schema<NotificationPreferenceFields>(
    {
      userId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        immutable: true,
      },
      budgetAlerts: { type: Boolean, default: true },
      transactionAlerts: { type: Boolean, default: true },
      monthlySummary: { type: Boolean, default: true },
      emailEnabled: { type: Boolean, default: true },
      pushEnabled: { type: Boolean, default: true },
      localNotificationsEnabled: { type: Boolean, default: false },
      savingsReminders: { type: Boolean, default: true },
      spendingAlerts: { type: Boolean, default: true },
    },
    { timestamps: true, strict: 'throw' },
  );

notificationPreferenceSchema.index({ userId: 1 }, { unique: true });

export const NotificationPreferenceModel =
  getOrCreateModel<NotificationPreferenceFields>(
    'NotificationPreference',
    notificationPreferenceSchema,
  );
