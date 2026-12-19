import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import type { DashboardSummary, NotificationPreferences } from '@nemo/shared';
import { formatPaiseAmount } from '../utils/financial-amount';
import { formatCalendarMonth } from '../utils/calendar-month';

const sourceTag = 'nemo-ai-local';
const channelId = 'nemo-reminders';

export async function requestLocalNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Nemo reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted
    ? current
    : await Notifications.requestPermissionsAsync();
  return permission.granted;
}

async function cancelNemoReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const nemoReminders = scheduled.filter(
    (notification) => notification.content.data?.source === sourceTag,
  );
  await Promise.all(
    nemoReminders.map((notification) =>
      Notifications.cancelScheduledNotificationAsync(notification.identifier),
    ),
  );
}

export async function clearLocalReminderSchedule(): Promise<void> {
  if (Platform.OS !== 'web') {
    await cancelNemoReminders();
  }
}

export async function syncLocalReminderSchedule(
  preferences: NotificationPreferences,
  hasBudgets: boolean,
  hasSavingsGoals: boolean,
): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  if (!preferences.localNotificationsEnabled) {
    await cancelNemoReminders();
    return;
  }
  const permitted = await requestLocalNotificationPermission();
  if (!permitted) {
    throw new Error(
      'Device notification permission is not enabled. Turn it on in system settings to receive local reminders.',
    );
  }
  await cancelNemoReminders();

  const commonContent = {
    sound: false,
    data: { source: sourceTag },
    ...(Platform.OS === 'android' ? { channelId } : {}),
  };
  if (preferences.budgetReminders && hasBudgets) {
    await Notifications.scheduleNotificationAsync({
      content: {
        ...commonContent,
        title: 'A gentle budget check-in',
        body: 'Review how your saved spending compares with this month’s budgets.',
        data: { source: sourceTag, kind: 'budget-reminder' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 2,
        hour: 10,
        minute: 0,
        ...(Platform.OS === 'android' ? { channelId } : {}),
      },
    });
  }
  if (preferences.savingsReminders && hasSavingsGoals) {
    await Notifications.scheduleNotificationAsync({
      content: {
        ...commonContent,
        title: 'A small savings check-in',
        body: 'Review your recorded savings-goal progress in Nemo.',
        data: { source: sourceTag, kind: 'savings-reminder' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 5,
        hour: 10,
        minute: 0,
        ...(Platform.OS === 'android' ? { channelId } : {}),
      },
    });
  }
  if (preferences.monthlySummary) {
    await Notifications.scheduleNotificationAsync({
      content: {
        ...commonContent,
        title: 'Your monthly Nemo summary',
        body: 'Open Nemo to review the previous month’s recorded income and expenses.',
        data: { source: sourceTag, kind: 'monthly-summary-reminder' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
        day: 1,
        hour: 10,
        minute: 0,
        ...(Platform.OS === 'android' ? { channelId } : {}),
      },
    });
  }
}

export async function notifyBudgetCrossing(
  categoryName: string,
  limitPaise: number,
): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) {
    return false;
  }
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Budget limit reached',
      body: `Your recorded ${categoryName} spending reached ${formatPaiseAmount(limitPaise)}. Review the budget in Nemo.`,
      data: { source: sourceTag, kind: 'budget-crossing' },
      sound: false,
      ...(Platform.OS === 'android' ? { channelId } : {}),
    },
    trigger: null,
  });
  return true;
}

export async function shouldSendPreviousMonthSummary(
  userId: string,
  month: string,
): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  const markerKey = `nemo-monthly-summary:${userId}:${month}`;
  const [marker, permission] = await Promise.all([
    SecureStore.getItemAsync(markerKey),
    Notifications.getPermissionsAsync(),
  ]);
  return marker !== 'sent' && permission.granted;
}

export async function notifyPreviousMonthSummary(
  userId: string,
  summary: DashboardSummary,
): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  const markerKey = `nemo-monthly-summary:${userId}:${summary.month}`;
  if ((await SecureStore.getItemAsync(markerKey)) === 'sent') {
    return false;
  }
  const permitted = await Notifications.getPermissionsAsync();
  if (!permitted.granted) {
    return false;
  }
  const monthLabel = formatCalendarMonth(summary.month);
  const body =
    summary.recordedTransactionCount === 0
      ? `${monthLabel}: no transactions were recorded in Nemo.`
      : `${monthLabel}: recorded income ${formatPaiseAmount(summary.incomePaise)} and expenses ${formatPaiseAmount(summary.expensesPaise)}.`;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Your recorded monthly summary',
      body,
      data: { source: sourceTag, kind: 'monthly-summary' },
      sound: false,
      ...(Platform.OS === 'android' ? { channelId } : {}),
    },
    trigger: null,
  });
  await SecureStore.setItemAsync(markerKey, 'sent');
  return true;
}
