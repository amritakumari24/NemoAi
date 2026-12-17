import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BottomNavigation } from '../../../components/ui/BottomNavigation';
import { useTheme } from '../../../theme/ThemeContext';

export default function MainTabsLayout() {
  const { colors } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack
        screenOptions={{
          animation: 'fade',
          contentStyle: { backgroundColor: colors.background },
          headerShown: false,
        }}
      />
      <BottomNavigation />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
