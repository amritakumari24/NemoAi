import { NemoMascot } from '../../../components/mascot/NemoMascot';
import { AppCard, AppHeader, AppScreen, EmptyState } from '../../../components/ui';

export default function BudgetsScreen() {
  return (
    <AppScreen>
      <AppHeader
        eyebrow="PLAN AHEAD"
        title="Budgets"
        subtitle="Build a plan that feels right for you."
      />
      <AppCard layout="centered">
        <EmptyState
          description="Your budget overview will be ready when you choose to set up a budget. No estimates or financial figures are generated."
          illustration={<NemoMascot expression="listening" size={106} />}
          title="No budgets yet"
        />
      </AppCard>
    </AppScreen>
  );
}

