import { Redirect } from 'expo-router';
import { AuthLoadingScreen } from '../components/auth/AuthLoadingScreen';
import { useAuth } from '../contexts/AuthContext';

export default function IndexScreen() {
  const { isLoading, session } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  return <Redirect href={session ? '/(app)/(tabs)' : '/(auth)/login'} />;
}
