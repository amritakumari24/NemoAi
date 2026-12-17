import { Redirect, Stack } from 'expo-router';
import { AuthLoadingScreen } from '../../components/auth/AuthLoadingScreen';
import { useAuth } from '../../contexts/AuthContext';

export default function AuthLayout() {
  const { isLoading, session } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }
  if (session) {
    return <Redirect href="/(app)/(tabs)" />;
  }

  return <Stack screenOptions={{ animation: 'fade', headerShown: false }} />;
}
