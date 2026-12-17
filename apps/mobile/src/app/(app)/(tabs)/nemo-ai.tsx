import { StyleSheet, Text } from 'react-native';
import { NemoMascot } from '../../../components/mascot/NemoMascot';
import { AppCard, AppHeader, AppScreen, SectionHeader } from '../../../components/ui';
import { useTheme } from '../../../theme/ThemeContext';

export default function NemoAiScreen() {
  const { colors } = useTheme();
  return (
    <AppScreen>
      <AppHeader
        eyebrow="YOUR COMPANION"
        title="Nemo AI"
        subtitle="A thoughtful space to make sense of your finances."
      />
      <AppCard layout="centeredContent">
        <NemoMascot expression="listening" size={132} />
        <SectionHeader title="Here to listen" />
        <Text style={[styles.description, { color: colors.secondaryText }]}>
          Nemo conversations are not available yet. When they are added, AI
          requests will be handled securely by the backend.
        </Text>
      </AppCard>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  description: {
    maxWidth: 340,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
});
