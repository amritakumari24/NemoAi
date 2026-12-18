import { useState } from 'react';
import { Redirect, Stack, useSegments } from 'expo-router';
import { AuthButton, AuthNotice, AuthScreen } from '../../components/auth/AuthComponents';
import { AuthLoadingScreen } from '../../components/auth/AuthLoadingScreen';
import { useAuth } from '../../contexts/AuthContext';
import { useProfile } from '../../contexts/ProfileContext';
import { authErrorMessage } from '../../services/api';

export default function ProtectedAppLayout() {
  const {
    authError,
    isLoading,
    profile,
    retryProfileSync,
    session,
    signOut,
  } = useAuth();
  const {
    profile: financialProfile,
    isLoading: isProfileLoading,
    error: profileError,
    refreshProfile,
  } = useProfile();
  const segments = useSegments();
  const isOnboardingRoute = segments.join('/').includes('/onboarding');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (isLoading || isProfileLoading) {
    return <AuthLoadingScreen />;
  }
  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }
  if (!profile || !financialProfile) {
    const retry = async () => {
      setActionError(null);
      setIsRetrying(true);
      try {
        await Promise.all([retryProfileSync(), refreshProfile()]);
      } catch (error) {
        setActionError(authErrorMessage(error));
      } finally {
        setIsRetrying(false);
      }
    };
    const logout = async () => {
      setActionError(null);
      setIsSigningOut(true);
      try {
        await signOut();
      } catch (error) {
        setActionError(authErrorMessage(error));
      } finally {
        setIsSigningOut(false);
      }
    };

    return (
      <AuthScreen
        description="Your secure account is signed in, but Nemo could not load its profile."
        eyebrow="PROFILE CHECK"
        title="One more step."
      >
        <AuthNotice>
          {actionError ??
            profileError ??
            authError ??
            'Try again or sign out.'}
        </AuthNotice>
        <AuthButton
          label="Try again"
          loading={isRetrying}
          onPress={() => void retry()}
        />
        <AuthButton
          label="Sign out"
          loading={isSigningOut}
          onPress={() => void logout()}
          secondary
        />
      </AuthScreen>
    );
  }

  if (
    financialProfile.onboarding.status !== 'completed' &&
    !isOnboardingRoute
  ) {
    return <Redirect href="/(app)/onboarding" />;
  }

  return <Stack screenOptions={{ animation: 'fade', headerShown: false }} />;
}
