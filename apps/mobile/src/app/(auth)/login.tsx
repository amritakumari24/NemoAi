import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { signInSchema } from '@nemo/shared';
import {
  AuthButton,
  AuthInput,
  AuthNotice,
  AuthScreen,
} from '../../components/auth/AuthComponents';
import { authErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme/ThemeContext';

export default function LoginScreen() {
  const { authError, isConfigured, signIn } = useAuth();
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async () => {
    setErrorMessage(null);
    const result = signInSchema.safeParse({ email, password });
    if (!result.success) {
      setErrorMessage(result.error.issues[0]?.message ?? 'Check your details.');
      return;
    }

    setIsSubmitting(true);
    try {
      await signIn(result.data);
    } catch (error) {
      setErrorMessage(authErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScreen
      description="Sign in to pick up where you left off."
      eyebrow="WELCOME BACK"
      title="Good to see you."
    >
      {!isConfigured ? (
        <AuthNotice>{authError ?? 'Set EXPO_PUBLIC_API_URL to the Nemo backend.'}</AuthNotice>
      ) : null}
      {errorMessage ? <AuthNotice>{errorMessage}</AuthNotice> : null}
      <AuthInput
        autoComplete="email"
        keyboardType="email-address"
        label="Email"
        onChangeText={setEmail}
        placeholder="you@example.com"
        textContentType="emailAddress"
        value={email}
      />
      <AuthInput
        autoComplete="current-password"
        label="Password"
        onChangeText={setPassword}
        placeholder="Your password"
        secureTextEntry
        textContentType="password"
        value={password}
      />
      <Link asChild href="/(auth)/forgot-password">
        <Pressable accessibilityRole="link" style={{ alignSelf: 'flex-end' }}>
          <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>
            Forgot password?
          </Text>
        </Pressable>
      </Link>
      <AuthButton
        label="Sign in"
        loading={isSubmitting}
        onPress={() => void submit()}
      />
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'center' }}>
        <Text style={{ color: colors.secondaryText, fontSize: 13 }}>
          New to Nemo?{' '}
        </Text>
        <Link asChild href="/(auth)/signup">
          <Pressable accessibilityRole="link">
            <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>
              Create an account
            </Text>
          </Pressable>
        </Link>
      </View>
    </AuthScreen>
  );
}
