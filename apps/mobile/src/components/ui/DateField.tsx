import { useEffect, useState } from 'react';
import {
  DateTimePickerAndroid,
  default as DateTimePicker,
} from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { displayCalendarDate, formatCalendarDate, parseCalendarDate } from '../../utils/calendar-date';
import { radii, spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';
import { TextInput } from './TextInput';

interface DateFieldProps {
  label: string;
  value: Date | null;
  onChange(value: Date | null): void;
  allowClear?: boolean;
}

export function DateField({
  label,
  value,
  onChange,
  allowClear = false,
}: DateFieldProps) {
  const { colors } = useTheme();
  const [webValue, setWebValue] = useState(
    value ? formatCalendarDate(value) : '',
  );
  const [showIosPicker, setShowIosPicker] = useState(false);

  useEffect(() => {
    setWebValue(value ? formatCalendarDate(value) : '');
  }, [value]);

  const openPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: value ?? new Date(),
        mode: 'date',
        onValueChange: (_event, selectedDate) => {
          if (selectedDate) {
            onChange(selectedDate);
          }
        },
      });
      return;
    }
    setShowIosPicker(true);
  };

  if (Platform.OS === 'web') {
    return (
      <TextInput
        label={label}
        value={webValue}
        onChangeText={(nextValue) => {
          setWebValue(nextValue);
          if (!nextValue) {
            onChange(null);
            return;
          }
          const parsed = parseCalendarDate(nextValue);
          if (parsed) {
            onChange(parsed);
          }
        }}
        placeholder="YYYY-MM-DD"
        helperText="Enter a date as YYYY-MM-DD."
        autoCapitalize="none"
        accessibilityLabel={label}
      />
    );
  }

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ? displayCalendarDate(value) : 'Select date'}`}
          onPress={openPicker}
          style={[
            styles.dateButton,
            { backgroundColor: colors.input, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.dateText, { color: value ? colors.text : colors.secondaryText }]}>
            {value ? displayCalendarDate(value) : 'Select date'}
          </Text>
        </Pressable>
        {allowClear && value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label.toLowerCase()}`}
            hitSlop={8}
            onPress={() => onChange(null)}
          >
            <Text style={[styles.clearText, { color: colors.primary }]}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {Platform.OS === 'ios' && showIosPicker ? (
        <View
          style={[
            styles.iosPicker,
            { backgroundColor: colors.input, borderColor: colors.border },
          ]}
        >
          <DateTimePicker
            display="spinner"
            mode="date"
            onValueChange={(_event, selectedDate) => {
              if (selectedDate) {
                onChange(selectedDate);
              }
            }}
            value={value ?? new Date()}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowIosPicker(false)}
            style={styles.doneButton}
          >
            <Text style={[styles.clearText, { color: colors.primary }]}>Done</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dateButton: {
    minHeight: 52,
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radii.sm,
  },
  dateText: {
    fontSize: 15,
  },
  clearText: {
    fontSize: 14,
    fontWeight: '700',
  },
  iosPicker: {
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.md,
  },
  doneButton: {
    alignSelf: 'flex-end',
    padding: spacing.md,
  },
});
