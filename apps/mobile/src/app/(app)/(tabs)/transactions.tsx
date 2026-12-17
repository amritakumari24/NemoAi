import { NemoMascot } from '../../../components/mascot/NemoMascot';
import { AppCard, AppHeader, AppScreen, EmptyState } from '../../../components/ui';

export default function TransactionsScreen() {
  return (
    <AppScreen>
      <AppHeader
        eyebrow="YOUR ACTIVITY"
        title="Transactions"
        subtitle="A clear record of money coming in and going out."
      />
      <AppCard layout="centered">
        <EmptyState
          description="When you add your first transaction, it will appear here. No sample transactions or amounts are shown."
          illustration={<NemoMascot expression="thinking" size={106} />}
          title="Nothing here yet"
        />
      </AppCard>
    </AppScreen>
  );
}

