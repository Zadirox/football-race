import { Panel, Notice } from '@/components/ui/Panel';
import { TrophyRoom } from './TrophyRoom';
import { getMyAchievementsStateAction } from '@/lib/actions/achievements';
import { serverEnv } from '@/lib/env';
import { db } from '@/lib/db';
import { loadChristmasThiefAura } from '@/lib/repo/winter-aura';

export const dynamic = 'force-dynamic';

export default async function AchievementsPage() {
  const { achievementsEnabled, databaseUrl, winterCosmeticsEnabled } = serverEnv();

  if (!achievementsEnabled) {
    return (
      <Panel size="wide" title="Достижения" subtitle="Раздел достижений пока выключен.">
        <Notice>Достижения временно отключены.</Notice>
      </Panel>
    );
  }

  const state = await getMyAchievementsStateAction();

  if (!state.profileId) {
    return (
      <Panel size="wide" title="Достижения" subtitle="Прогресс, награды и история вашего пути.">
        <Notice tone="info">Войдите, чтобы видеть свои достижения.</Notice>
      </Panel>
    );
  }

  const winterAura = databaseUrl && winterCosmeticsEnabled
    ? await loadChristmasThiefAura(db(), state.profileId)
    : undefined;
  return <TrophyRoom state={state} winterAuraReward={winterAura ? { grantId: winterAura.grant_id, pendingFirstView: winterAura.reward_scene_pending } : null} />;
}
