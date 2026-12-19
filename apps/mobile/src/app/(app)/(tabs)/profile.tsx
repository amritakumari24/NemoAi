import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  AppCard,
  AppHeader,
  AppModal,
  AppScreen,
  SecondaryButton,
  SectionHeader,
  ThemeToggle,
} from '../../../components/ui';
import { AuthNotice } from '../../../components/auth/AuthComponents';
import { useAuth } from '../../../contexts/AuthContext';
import { useProfile } from '../../../contexts/ProfileContext';
import { authErrorMessage } from '../../../services/api';
import { clearLocalReminderSchedule } from '../../../services/local-notifications';
import { useTheme } from '../../../theme/ThemeContext';
import { radii, spacing } from '../../../theme/tokens';

export default function ProfileScreen() {
  const { profile, signOut } = useAuth();
  const { profile: financialProfile } = useProfile();
  const { colors } = useTheme();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isAboutVisible, setIsAboutVisible] = useState(false);

  const logout = async () => {
    setLogoutError(null);
    setIsSigningOut(true);
    try {
      await signOut();
      try {
        await clearLocalReminderSchedule();
      } catch (notificationError) {
        console.warn(
          'Local reminders could not be cleared after sign-out.',
          notificationError,
        );
      }
    } catch (error) {
      setLogoutError(authErrorMessage(error));
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader
        eyebrow="YOUR ACCOUNT"
        title="Profile"
        subtitle="Manage your Nemo experience."
      />
      <AppCard layout="profile">
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text style={[styles.avatarText, { color: colors.onPrimary }]}>
            {(financialProfile?.displayName ?? profile?.displayName)
              ?.slice(0, 1)
              .toUpperCase() ?? 'N'}
          </Text>
        </View>
        <View style={styles.profileCopy}>
          <Text style={[styles.name, { color: colors.text }]}>
            {financialProfile?.displayName ?? profile?.displayName}
          </Text>
          <Text style={[styles.email, { color: colors.secondaryText }]}>
            {profile?.email}
          </Text>
        </View>
      </AppCard>

      <AppCard>
        <SectionHeader title="Financial profile" />
        <Text style={[styles.aboutCopy, { color: colors.secondaryText }]}>
          Your onboarding details are private and can be updated at any time.
        </Text>
        <View style={styles.aboutButton}>
          <SecondaryButton
            label="Edit onboarding details"
            onPress={() =>
              router.push('/(app)/onboarding?edit=true')
            }
          />
        </View>
        {financialProfile ? (
          <Text style={[styles.status, { color: colors.secondaryText }]}>
            Status: {financialProfile.onboarding.status.replace('_', ' ')}
          </Text>
        ) : null}
      </AppCard>

      <AppCard>
        <SectionHeader title="Appearance" />
        <View style={styles.divider}>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
        </View>
        <ThemeToggle />
      </AppCard>

      <AppCard>
        <SectionHeader title="Tools and reminders" />
        <Text style={[styles.aboutCopy, { color: colors.secondaryText }]}>
          Explore purchase scenarios and choose which local reminders Nemo may
          show on this device.
        </Text>
        <View style={styles.aboutButton}>
          <SecondaryButton
            label="Purchase simulator"
            onPress={() =>
              router.push(
                '/(app)/purchase-simulator' as import('expo-router').Href,
              )
            }
          />
        </View>
        <View style={styles.aboutButton}>
          <SecondaryButton
            label="Notification settings"
            onPress={() =>
              router.push(
                '/(app)/notification-settings' as import('expo-router').Href,
              )
            }
          />
        </View>
      </AppCard>

      <AppCard>
        <SectionHeader title="About Nemo" />
        <Text style={[styles.aboutCopy, { color: colors.secondaryText }]}>
          Your money, made clearer.
        </Text>
        <View style={styles.aboutButton}>
          <SecondaryButton
            label="Learn about this app"
            onPress={() => setIsAboutVisible(true)}
          />
        </View>
      </AppCard>

      {logoutError ? <AuthNotice>{logoutError}</AuthNotice> : null}
      <SecondaryButton
        label="Sign out"
        loading={isSigningOut}
        onPress={() => void logout()}
      />
      <AppModal
        onClose={() => setIsAboutVisible(false)}
        title="About Nemo AI"
        visible={isAboutVisible}
      >
        <Text style={[styles.modalCopy, { color: colors.secondaryText }]}>
          Nemo is a personal finance companion in development. Financial
          summaries, budgets, and AI guidance will only be shown when supported
          by your own data.
        </Text>
      </AppModal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  avatarText: {
    fontSize: 23,
    fontWeight: '800',
  },
  profileCopy: {
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: '700',
  },
  email: {
    marginTop: spacing.xs,
    fontSize: 13,
  },
  divider: {
    paddingVertical: spacing.md,
  },
  line: {
    height: StyleSheet.hairlineWidth,
  },
  aboutCopy: {
    marginTop: spacing.md,
    fontSize: 13,
    lineHeight: 19,
  },
  aboutButton: {
    marginTop: spacing.lg,
  },
  status: {
    marginTop: spacing.md,
    fontSize: 12,
    textTransform: 'capitalize',
  },
  modalCopy: {
    fontSize: 14,
    lineHeight: 22,
  },
});
