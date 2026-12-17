import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { passwordResetRequestSchema } from '@nemo/shared';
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
  const { requestPasswordReset } = useAuth();
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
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
      description="We’ll send password reset instructions if this email is registered."
      eyebrow="ACCOUNT RECOVERY"
      title="Let’s get you back in."
    >
      {errorMessage ? <AuthNotice>{errorMessage}</AuthNotice> : null}
      {successMessage ? (
        <AuthNotice tone="success">{successMessage}</AuthNotice>
      ) : null}
      <AuthInput
        autoComplete="email"
        keyboardType="email-address"
        label="Email"
        onChangeText={setEmail}
        placeholder="you@example.com"
        textContentType="emailAddress"
        value={email}
      />
      <AuthButton
        label="Send reset instructions"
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
