import { useState } from 'react';
import { Redirect, Stack } from 'expo-router';
import { AuthButton, AuthNotice, AuthScreen } from '../../components/auth/AuthComponents';
import { AuthLoadingScreen } from '../../components/auth/AuthLoadingScreen';
import { useAuth } from '../../contexts/AuthContext';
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
  const [actionError, setActionError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (isLoading) {
    return <AuthLoadingScreen />;
  }
  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }
  if (!profile) {
    const retry = async () => {
      setActionError(null);
      setIsRetrying(true);
      try {
        await retryProfileSync();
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
        <AuthNotice>{actionError ?? authError ?? 'Try again or sign out.'}</AuthNotice>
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

  return <Stack screenOptions={{ animation: 'fade', headerShown: false }} />;
}
