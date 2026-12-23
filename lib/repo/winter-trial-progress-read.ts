import type { TransactionSql } from 'postgres';
import { SECRET_HUNTER_ID, type WinterTrialId } from '@/lib/game/winter-trials';

export type WinterTrialProgressItem = {
  trialId: WinterTrialId;
  name: string;
  completed: boolean;
  completedAt: string | null;
};

export type WinterTrialProgressContract = {
  trials: WinterTrialProgressItem[];
  completedCount: number;
  totalCount: number;
  allCompleted: boolean;
  finalReward: {
    aura: { name: string; earned: boolean; grantedAt: string | null };
    santaGift: { earned: boolean; grantedAt: string | null; status: 'not_earned' | 'pending' | 'available' | 'opened' | 'unknown' };
  };
};

const TRIALS: ReadonlyArray<{ id: WinterTrialId; name: string }> = [
  { id: 'grinch', name: "Клык, который украл Рождество" },
  { id: 'snowman', name: "Служба безопасности Нового года" },
  { id: 'gift', name: "Новогодний контрафакт" },
  { id: 'fan', name: "Чемпионат Северного полюса" },
  { id: 'passenger', name: "Экспресс № 31/12" },
  { id: 'magic', name: "Сердце Зимней столицы" },
  { id: 'chimneySanta', name: "Ошибка доставки" },
  { id: 'manholeUltra', name: "Секретный фан-клуб" },
];

type WinRow = { trial_id: WinterTrialId; won_at: Date | string };
type AuraGrantRow = { granted_at: Date | string | null };
type SantaFoundationRow = { earned_at: Date | string | null; chest_status: string | null };

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function readWinterTrialProgress(tx: TransactionSql, profileId: string): Promise<WinterTrialProgressContract> {
  const wins = await tx<WinRow[]>`
    select trial_id, won_at
      from winter_trial_wins
     where profile_id = ${profileId}
  `;
  const byId = new Map<WinterTrialId, string | null>();
  for (const row of wins) byId.set(row.trial_id, toIso(row.won_at));

  const trials = TRIALS.map((t) => ({
    trialId: t.id,
    name: t.name,
    completed: byId.has(t.id),
    completedAt: byId.get(t.id) ?? null,
  }));
  const completedCount = trials.filter((t) => t.completed).length;

  const [aura] = await tx<AuraGrantRow[]>`
    select granted_at
      from achievement_grants
     where profile_id = ${profileId}
       and achievement_id = ${SECRET_HUNTER_ID}
       and tier = 'diamond'
       and reward_kind = 'cosmetic'
     order by granted_at desc
     limit 1
  `.catch(() => [] as AuraGrantRow[]);

  let santa: SantaFoundationRow | null = null;
  try {
    const rows = await tx<SantaFoundationRow[]>`
      select f.earned_at, c.status as chest_status
        from new_year_campaign_foundations f
        left join triumph_chests c on c.id = f.chest_id
       where f.profile_id = ${profileId}
         and f.campaign_id = 'ny2027'
         and f.foundation_key = 'secret_hunter'
       limit 1
    `;
    santa = rows[0] ?? null;
  } catch {
    santa = null;
  }

  const santaStatus: WinterTrialProgressContract['finalReward']['santaGift']['status'] = !santa
    ? (completedCount >= 8 ? 'pending' : 'not_earned')
    : santa.chest_status === 'opened' ? 'opened'
    : santa.chest_status === 'available' ? 'available'
    : santa.chest_status ? 'pending'
    : 'pending';

  return {
    trials,
    completedCount,
    totalCount: TRIALS.length,
    allCompleted: completedCount >= TRIALS.length,
    finalReward: {
      aura: {
        name: 'Похититель Рождества',
        earned: Boolean(aura),
        grantedAt: toIso(aura?.granted_at),
      },
      santaGift: {
        earned: Boolean(santa) || completedCount >= 8,
        grantedAt: toIso(santa?.earned_at),
        status: santaStatus,
      },
    },
  };
}
