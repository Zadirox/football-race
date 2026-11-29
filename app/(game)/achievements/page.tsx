import { Panel, Notice } from '@/components/ui/Panel';
import { AchievementsScreen } from '@/components/achievements/AchievementsScreen';
import { getMyAchievementsStateAction } from '@/lib/actions/achievements';
import { serverEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default async function AchievementsPage() {
  const { achievementsEnabled } = serverEnv();

  if (!achievementsEnabled) {
    return (
      <Panel title="Достижения" subtitle="Раздел достижений пока выключен.">
        <Notice>Достижения временно недоступны.</Notice>
      </Panel>
    );
  }

  const state = await getMyAchievementsStateAction();

  if (!state.profileId) {
    return (
      <Panel title="Достижения" subtitle="Прогресс, уровни и награды за вашу игру.">
        <Notice tone="info">Войдите, чтобы видеть свои достижения.</Notice>
      </Panel>
    );
  }

  return (
    <Panel title="Достижения" subtitle="Прогресс, уровни и награды за вашу игру.">
      <AchievementsScreen initialState={state} />
    </Panel>
  );
}
