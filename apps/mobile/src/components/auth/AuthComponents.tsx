import { useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { APP_NAME } from '@nemo/shared';
import { useTheme } from '../../theme/ThemeContext';
import { PrimaryButton, SecondaryButton } from '../ui/Buttons';
import { TextInputField } from '../ui/TextInput';

interface AuthScreenProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthScreen({
  eyebrow,
  title,
  description,
  children,
}: AuthScreenProps) {
  const { colors, mode } = useTheme();
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandRow}>
          <View style={[styles.brandMark, { backgroundColor: colors.primary }]}>
            <Text style={[styles.brandMarkText, { color: colors.onPrimary }]}>N</Text>
          </View>
          <Text style={[styles.brandName, { color: colors.text }]}>{APP_NAME}</Text>
        </View>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.eyebrow, { color: colors.accent }]}>{eyebrow}</Text>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.description, { color: colors.secondaryText }]}>
            {description}
          </Text>
          <View style={styles.form}>{children}</View>
        </View>
        <Text style={[styles.footer, { color: colors.secondaryText }]}>
          A calmer way to feel in control.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

interface AuthInputProps {
  label: string;
  value: string;
  onChangeText(value: string): void;
  placeholder: string;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
  secureTextEntry?: boolean;
  textContentType?: TextInputProps['textContentType'];
}

export function AuthInput({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete,
  secureTextEntry = false,
  textContentType,
}: AuthInputProps) {
  const { colors } = useTheme();
  const [passwordVisible, setPasswordVisible] = useState(false);

  return (
    <TextInputField
      autoCapitalize={autoCapitalize}
      autoComplete={autoComplete}
      keyboardType={keyboardType}
      label={label}
      onChangeText={onChangeText}
      placeholder={placeholder}
      secureTextEntry={secureTextEntry && !passwordVisible}
      textContentType={textContentType}
      trailingAdornment={
        secureTextEntry ? (
          <Pressable
            accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setPasswordVisible((visible) => !visible)}
            style={styles.visibilityButton}
          >
            <Text style={[styles.visibilityText, { color: colors.primary }]}>
              {passwordVisible ? 'Hide' : 'Show'}
            </Text>
          </Pressable>
        ) : undefined
      }
      value={value}
    />
  );
}

interface AuthButtonProps {
  label: string;
  onPress(): void;
  loading?: boolean;
  disabled?: boolean;
  secondary?: boolean;
}

export function AuthButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  secondary = false,
}: AuthButtonProps) {
  const Button = secondary ? SecondaryButton : PrimaryButton;
  return (
    <Button
      disabled={disabled}
      label={label}
      loading={loading}
      onPress={onPress}
    />
  );
}

interface AuthNoticeProps {
  children: ReactNode;
  tone?: 'error' | 'success';
}

export function AuthNotice({ children, tone = 'error' }: AuthNoticeProps) {
  const { colors } = useTheme();
  const isError = tone === 'error';

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.notice,
        {
          backgroundColor: isError
            ? colors.errorBackground
            : colors.successBackground,
          borderColor: isError ? colors.danger : colors.success,
          borderWidth: 1,
        },
      ]}
    >
      <Text
        style={[
          styles.noticeText,
          { color: isError ? colors.danger : colors.success },
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  brandMark: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  brandMarkText: {
    fontSize: 23,
    fontWeight: '800',
  },
  brandName: {
    marginLeft: 10,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    padding: 24,
    borderWidth: 1,
    borderRadius: 24,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    marginTop: 10,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  description: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
  },
  form: {
    marginTop: 24,
    gap: 16,
  },
  visibilityButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingLeft: 8,
  },
  visibilityText: {
    fontSize: 12,
    fontWeight: '700',
  },
  notice: {
    padding: 12,
    borderRadius: 12,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 19,
  },
  footer: {
    marginTop: 24,
    fontSize: 12,
    textAlign: 'center',
  },
});
