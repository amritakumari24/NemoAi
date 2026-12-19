import { useState } from 'react';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { passwordResetConfirmSchema, passwordResetRequestSchema } from '@nemo/shared';
import {
  AuthButton,
  AuthInput,
  AuthNotice,
  AuthScreen,
} from '../../components/auth/AuthComponents';
import { authErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme/ThemeContext';

export default function ForgotPasswordScreen() {
  const { confirmPasswordReset, requestPasswordReset } = useAuth();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token : '';
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (token) {
      const reset = passwordResetConfirmSchema.safeParse({ token, password });
      if (!reset.success) {
        setErrorMessage(reset.error.issues[0]?.message ?? 'Enter a valid password.');
        return;
      }
      setIsSubmitting(true);
      try {
        await confirmPasswordReset(reset.data.token, reset.data.password);
        router.replace('/(auth)/login');
      } catch (error) {
        setErrorMessage(authErrorMessage(error));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const result = passwordResetRequestSchema.safeParse({ email });
    if (!result.success) {
      setErrorMessage(result.error.issues[0]?.message ?? 'Enter a valid email.');
      return;
    }

    setIsSubmitting(true);
    try {
      await requestPasswordReset(result.data.email);
      setSuccessMessage(
        'If an account exists for this email, password reset instructions are on the way.',
      );
    } catch (error) {
      setErrorMessage(authErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScreen
      description={token ? 'Choose a new password for your Nemo account.' : 'We’ll email a one-time reset link if this address belongs to an account.'}
      eyebrow={token ? 'NEW PASSWORD' : 'ACCOUNT RECOVERY'}
      title={token ? 'Set a new password.' : 'Let’s get you back in.'}
    >
      {errorMessage ? <AuthNotice>{errorMessage}</AuthNotice> : null}
      {successMessage ? (
        <AuthNotice tone="success">{successMessage}</AuthNotice>
      ) : null}
      {token ? <AuthInput
        autoComplete="new-password"
        label="New password"
        onChangeText={setPassword}
        placeholder="At least 12 characters"
        secureTextEntry
        textContentType="newPassword"
        value={password}
      /> : <AuthInput
        autoComplete="email"
        keyboardType="email-address"
        label="Email"
        onChangeText={setEmail}
        placeholder="you@example.com"
        textContentType="emailAddress"
        value={email}
      />}
      <AuthButton
        label={token ? 'Change password' : 'Send reset link'}
        loading={isSubmitting}
        onPress={() => void submit()}
      />
      <Link asChild href="/(auth)/login">
        <Pressable accessibilityRole="link" style={{ alignSelf: 'center', padding: 8 }}>
          <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>
            Back to sign in
          </Text>
        </Pressable>
      </Link>
    </AuthScreen>
  );
}
