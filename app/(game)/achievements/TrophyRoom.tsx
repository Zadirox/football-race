import type { AchievementsStateView } from '@/lib/types';
import { Panel } from '@/components/ui/Panel';
import { AchievementsScreen } from '@/components/achievements/AchievementsScreen';
import styles from './trophy-room.module.css';

export function TrophyRoom({state, winterAuraReward}: {
  state: AchievementsStateView;
  winterAuraReward?: { grantId: string; pendingFirstView: boolean } | null;
}) {
  const total = state.achievements.length;
  const earned = state.achievements.filter(item=>Boolean(item.highestTier)).length;
  const inProgress = state.achievements.filter(item=>!item.highestTier&&!item.secret&&item.progress>0).length;
  return (
    <Panel winterRoom="achievements" size="wide" title="Достижения" subtitle="Прогресс, награды и история вашего пути.">
      <div className={styles.room}>
        {state.canView&&total>0&&<div className={styles.summary}>
          <div className={styles.wreath}>
            <svg viewBox="0 0 152 68" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M37 59C21 55 14 35 15 13m100 46c16-4 23-24 22-46M25 51c-8 0-12-6-15-13m20 16c-6-5-7-13-7-18m-5 5c-6-2-9-6-11-12m10 3c6-4 6-7 6-13m-8 5C9 19 9 14 10 8m117 43c8 0 12-6 15-13m-20 16c6-5 7-13 7-18m5 5c6-2 9-6 11-12m-10 3c-6-4-6-7-6-13m8 5c6-5 6-10 5-16"/>
              <path d="M33 59h86M33 8h86" opacity=".55"/>
            </svg>
            <span>Получено<br/><strong>{earned}</strong> <b>из {total}</b></span>
          </div>
          <div className={styles.track} role="progressbar" aria-label="Получено достижений" aria-valuemin={0} aria-valuemax={total} aria-valuenow={earned}>
            <span style={{width:`${(earned/total)*100}%`}} />
          </div>
          <div className={styles.numbers}><span>В процессе <strong>{inProgress}</strong></span><span>Новые <strong>{state.unseenCount}</strong></span></div>
        </div>}
        <AchievementsScreen initialState={state} winterAuraReward={winterAuraReward} />
      </div>
    </Panel>
  );
}
