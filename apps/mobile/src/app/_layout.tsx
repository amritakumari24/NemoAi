import { Stack } from 'expo-router';
import { AuthProvider } from '../contexts/AuthContext';
import { ProfileProvider } from '../contexts/ProfileContext';
import { ThemeProvider } from '../theme/ThemeContext';

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ProfileProvider>
          <Stack screenOptions={{ animation: 'fade', headerShown: false }} />
        </ProfileProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
