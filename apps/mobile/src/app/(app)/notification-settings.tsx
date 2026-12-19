import { useCallback, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { NotificationPreferences } from '@nemo/shared';
import {
  AppCard,
  AppHeader,
  AppScreen,
  ErrorState,
  LoadingSkeleton,
  SectionHeader,
} from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme/ThemeContext';
import { spacing } from '../../theme/tokens';
import {
  apiErrorMessage,
  fetchBudgets,
  fetchNotificationPreferences,
  fetchSavingsGoals,
  updateNotificationPreferences,
} from '../../services/api';
import {
  requestLocalNotificationPermission,
  syncLocalReminderSchedule,
} from '../../services/local-notifications';
import { currentCalendarMonth } from '../../utils/calendar-month';

type PreferenceKey = keyof NotificationPreferences;

const preferenceDescriptions: Record<
  Exclude<PreferenceKey, 'localNotificationsEnabled'>,
  { title: string; description: string }
> = {
  budgetReminders: {
    title: 'Budget reminders',
    description: 'A weekly device reminder to review your saved budget progress.',
  },
  savingsReminders: {
    title: 'Savings reminders',
    description: 'A weekly device reminder to review recorded goal progress.',
  },
  spendingAlerts: {
    title: 'Budget spending alerts',
    description: 'Alert when a transaction added in Nemo reaches or crosses a budget limit.',
  },
  monthlySummary: {
    title: 'Monthly summary',
    description: 'A monthly reminder and, when you open Nemo, a summary based on the previous month’s saved transactions.',
  },
};

function PreferenceSwitch({
  label,
  description,
  value,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  value: boolean;
  disabled: boolean;
  onChange(value: boolean): void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.preferenceRow}>
      <View style={styles.preferenceCopy}>
        <Text style={[styles.preferenceTitle, { color: colors.text }]}>
          {label}
        </Text>
        <Text style={[styles.description, { color: colors.secondaryText }]}>
          {description}
        </Text>
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={description}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.card}
      />
    </View>
  );
}

export default function NotificationSettingsScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const accessToken = session?.access_token ?? null;
  const [preferences, setPreferences] = useState<{
    userId: string;
    value: NotificationPreferences;
  } | null>(null);
  const [budgetCount, setBudgetCount] = useState(0);
  const [goalCount, setGoalCount] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [scheduleMessage, setScheduleMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const currentUserId = session?.user.id ?? null;
  const currentPreferences =
    preferences?.userId === currentUserId ? preferences.value : null;

  const loadSettings = useCallback(async () => {
    if (!accessToken || !currentUserId) {
      setLoadError('Sign in again to manage notification preferences.');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const month = currentCalendarMonth();
      const [loadedPreferences, budgets, goals] = await Promise.all([
        fetchNotificationPreferences(accessToken),
        fetchBudgets(accessToken, month),
        fetchSavingsGoals(accessToken),
      ]);
      setPreferences({ userId: currentUserId, value: loadedPreferences });
      setBudgetCount(budgets.budgets.length);
      setGoalCount(goals.goals.filter((goal) => goal.status === 'active').length);
    } catch (error) {
      setLoadError(apiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, currentUserId]);

  useFocusEffect(
    useCallback(() => {
      void loadSettings();
    }, [loadSettings]),
  );

  const updatePreference = async (
    key: PreferenceKey,
    value: boolean,
  ): Promise<void> => {
    if (!accessToken || !currentUserId || !currentPreferences) {
      setActionError('Sign in again before changing these preferences.');
      return;
    }
    setIsSaving(true);
    setActionError(null);
    setScheduleMessage(null);

    if (key === 'localNotificationsEnabled' && value) {
      try {
        const permitted = await requestLocalNotificationPermission();
        if (!permitted) {
          setActionError(
            Platform.OS === 'web'
              ? 'Device notifications are available in the Android and iOS app, not in the web build.'
              : 'Notification permission was not granted. You can enable it later in system settings.',
          );
          setIsSaving(false);
          return;
        }
      } catch (error) {
        setActionError(apiErrorMessage(error));
        setIsSaving(false);
        return;
      }
    }

    let updated: NotificationPreferences;
    try {
      updated = await updateNotificationPreferences(accessToken, {
        [key]: value,
      });
      setPreferences({ userId: currentUserId, value: updated });
    } catch (error) {
      setActionError(apiErrorMessage(error));
      setIsSaving(false);
      return;
    }

    try {
      await syncLocalReminderSchedule(
        updated,
        budgetCount > 0,
        goalCount > 0,
      );
      setScheduleMessage(
        updated.localNotificationsEnabled
          ? 'Your on-device reminder schedule is up to date.'
          : 'Nemo device reminders are turned off.',
      );
    } catch (error) {
      setScheduleMessage(
        `Preference saved, but the device schedule could not be updated: ${apiErrorMessage(error)}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const isLocallyEnabled = currentPreferences?.localNotificationsEnabled ?? false;

  return (
    <AppScreen>
      <AppHeader
        eyebrow="YOUR REMINDERS"
        title="Notifications"
        subtitle="Choose which gentle, device-local reminders Nemo may show."
        showBack
      />
      {loadError ? (
        <ErrorState
          title="Preferences unavailable"
          message={loadError}
          onRetry={() => void loadSettings()}
          retrying={isLoading}
        />
      ) : isLoading || !currentPreferences ? (
        <AppCard>
          <View style={styles.skeletons}>
            <LoadingSkeleton height={60} />
            <LoadingSkeleton height={60} />
            <LoadingSkeleton height={60} />
          </View>
        </AppCard>
      ) : (
        <>
          <AppCard>
            <SectionHeader title="On this device" />
            <PreferenceSwitch
              label="Allow local notifications"
              description="Notifications are scheduled on this phone only. Nemo does not send push notifications or email."
              value={currentPreferences.localNotificationsEnabled}
              disabled={isSaving}
              onChange={(value) =>
                void updatePreference('localNotificationsEnabled', value)
              }
            />
          </AppCard>

          <AppCard>
            <SectionHeader title="Reminder types" />
            {(Object.keys(preferenceDescriptions) as Array<
              Exclude<PreferenceKey, 'localNotificationsEnabled'>
            >).map((key) => (
              <PreferenceSwitch
                key={key}
                label={preferenceDescriptions[key].title}
                description={preferenceDescriptions[key].description}
                value={currentPreferences[key]}
                disabled={isSaving || !isLocallyEnabled}
                onChange={(value) => void updatePreference(key, value)}
              />
            ))}
            <Text style={[styles.description, { color: colors.secondaryText }]}>
              Budget and savings reminders are scheduled only when you have
              matching active data. Spending alerts are checked after a
              transaction is added or edited in Nemo, and notify only when a
              category crosses its budget limit.
            </Text>
          </AppCard>
          {actionError ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.status, { color: colors.danger }]}
            >
              {actionError}
            </Text>
          ) : null}
          {scheduleMessage ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.status, { color: colors.secondaryText }]}
            >
              {scheduleMessage}
            </Text>
          ) : null}
        </>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  skeletons: {
    gap: spacing.md,
  },
  preferenceRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#66708040',
  },
  preferenceCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  preferenceTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  description: {
    fontSize: 12,
    lineHeight: 18,
  },
  status: {
    fontSize: 13,
    lineHeight: 19,
  },
});
