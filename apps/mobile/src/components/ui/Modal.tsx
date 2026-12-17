import type { ReactNode } from 'react';
import {
  Modal as NativeModal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radii, spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';

interface AppModalProps {
  visible: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
}

export function Modal({
  visible,
  title,
  onClose,
  children,
}: AppModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <NativeModal
      accessibilityViewIsModal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <Pressable
          accessibilityLabel="Close dialog"
          accessibilityRole="button"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityRole="none"
          style={[
            styles.panel,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, spacing.xl),
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <Pressable
              accessibilityLabel="Close dialog"
              accessibilityRole="button"
              hitSlop={10}
              onPress={onClose}
              style={[styles.closeButton, { backgroundColor: colors.subtle }]}
            >
              <Text style={[styles.closeText, { color: colors.text }]}>×</Text>
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </NativeModal>
  );
}

export const AppModal = Modal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  panel: {
    maxHeight: '82%',
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    borderTopWidth: 1,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  closeText: {
    marginTop: -2,
    fontSize: 26,
    lineHeight: 30,
  },
  content: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
});
