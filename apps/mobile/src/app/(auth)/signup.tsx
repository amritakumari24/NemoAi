import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { signUpSchema } from '@nemo/shared';
import {
  AuthButton,
  AuthInput,
  AuthNotice,
  AuthScreen,
} from '../../components/auth/AuthComponents';
import { authErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme/ThemeContext';

export default function SignupScreen() {
  const { isConfigured, signUp } = useAuth();
  const { colors } = useTheme();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const result = signUpSchema.safeParse({ displayName, email, password });
    if (!result.success) {
      setErrorMessage(result.error.issues[0]?.message ?? 'Check your details.');
      return;
    }

    setIsSubmitting(true);
    try {
      const needsEmailConfirmation = await signUp(result.data);
      if (needsEmailConfirmation) {
        setSuccessMessage(
          'Check your inbox to confirm your email, then come back here to sign in.',
        );
      }
    } catch (error) {
      setErrorMessage(authErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScreen
      description="A few details to create your secure Nemo account."
      eyebrow="GET STARTED"
      title="Your next chapter."
    >
      {!isConfigured ? (
        <AuthNotice>
          Configure Supabase Auth in the mobile environment before creating an account.
        </AuthNotice>
      ) : null}
      {errorMessage ? <AuthNotice>{errorMessage}</AuthNotice> : null}
      {successMessage ? (
        <AuthNotice tone="success">{successMessage}</AuthNotice>
      ) : null}
      <AuthInput
        autoCapitalize="words"
        autoComplete="name"
        label="Your name"
        onChangeText={setDisplayName}
        placeholder="How should we greet you?"
        textContentType="name"
        value={displayName}
      />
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
        autoComplete="new-password"
        label="Password"
        onChangeText={setPassword}
        placeholder="At least 12 characters"
        secureTextEntry
        textContentType="newPassword"
        value={password}
      />
      <AuthButton
        label="Create account"
        loading={isSubmitting}
        onPress={() => void submit()}
      />
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'center' }}>
        <Text style={{ color: colors.secondaryText, fontSize: 13 }}>
          Already have an account?{' '}
        </Text>
        <Link asChild href="/(auth)/login">
          <Pressable accessibilityRole="link">
            <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>
              Sign in
            </Text>
          </Pressable>
        </Link>
      </View>
    </AuthScreen>
  );
}
