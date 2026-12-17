import type { ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  TextInput as NativeTextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps as NativeTextInputProps,
} from 'react-native';
import { radii, spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';

export interface TextInputFieldProps {
  label: string;
  value: string;
  onChangeText(value: string): void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: NativeTextInputProps['autoCapitalize'];
  autoComplete?: NativeTextInputProps['autoComplete'];
  textContentType?: NativeTextInputProps['textContentType'];
  secureTextEntry?: boolean;
  multiline?: boolean;
  editable?: boolean;
  leadingAdornment?: ReactNode;
  trailingAdornment?: ReactNode;
  helperText?: string;
  errorMessage?: string;
  accessibilityLabel?: string;
  testID?: string;
}

export function TextInput({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete,
  textContentType,
  secureTextEntry = false,
  multiline = false,
  editable = true,
  leadingAdornment,
  trailingAdornment,
  helperText,
  errorMessage,
  accessibilityLabel,
  testID,
}: TextInputFieldProps) {
  const { colors } = useTheme();
  const hasError = Boolean(errorMessage);

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View
        style={[
          styles.frame,
          {
            backgroundColor: colors.input,
            borderColor: hasError ? colors.danger : colors.border,
          },
          multiline && styles.multilineFrame,
          !editable && styles.readOnly,
        ]}
      >
        {leadingAdornment ? (
          <View style={styles.adornment}>{leadingAdornment}</View>
        ) : null}
        <NativeTextInput
          accessibilityLabel={accessibilityLabel ?? label}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          editable={editable}
          keyboardType={keyboardType}
          multiline={multiline}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.secondaryText}
          secureTextEntry={secureTextEntry}
          style={[
            styles.input,
            { color: colors.text },
            multiline && styles.multilineInput,
          ]}
          testID={testID}
          textContentType={textContentType}
          value={value}
        />
        {trailingAdornment ? (
          <View style={styles.adornment}>{trailingAdornment}</View>
        ) : null}
      </View>
      {errorMessage || helperText ? (
        <Text
          accessibilityLiveRegion={hasError ? 'polite' : 'none'}
          style={[
            styles.helpText,
            { color: hasError ? colors.danger : colors.secondaryText },
          ]}
        >
          {errorMessage ?? helperText}
        </Text>
      ) : null}
    </View>
  );
}

export const TextInputField = TextInput;

export interface AmountInputProps
  extends Omit<TextInputFieldProps, 'keyboardType' | 'leadingAdornment'> {
  currencySymbol?: string;
}

export function AmountInput({
  currencySymbol = '₹',
  ...props
}: AmountInputProps) {
  const { colors } = useTheme();

  return (
    <TextInputField
      {...props}
      keyboardType="decimal-pad"
      leadingAdornment={
        <Text style={[styles.currency, { color: colors.secondaryText }]}>
          {currencySymbol}
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  field: {
    gap: spacing.sm,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  frame: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radii.sm,
  },
  multilineFrame: {
    minHeight: 108,
    alignItems: 'flex-start',
    paddingVertical: spacing.md,
  },
  readOnly: {
    opacity: 0.64,
  },
  input: {
    flex: 1,
    minHeight: 50,
    paddingVertical: spacing.sm,
    fontSize: 15,
  },
  multilineInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  adornment: {
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  currency: {
    fontSize: 16,
    fontWeight: '700',
  },
  helpText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
