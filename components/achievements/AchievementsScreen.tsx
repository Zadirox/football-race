'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { markMyAchievementUnlocksSeenAction } from '@/lib/actions/achievements';
import {
  ACHIEVEMENT_CATEGORY_LABELS,
  ACHIEVEMENT_TIER_LABELS,
  achievementBadgeSrc,
  formatAchievementReward,
  groupAchievementsByCategory,
} from '@/lib/achievements/ui';
import type { AchievementItemView, AchievementTier, AchievementsStateView } from '@/lib/types';
import { SecretHunterCard } from './SecretHunterCard';
import { SECRET_HUNTER_ID } from '@/lib/game/winter-trials';
import { EmptyState, Notice, SectionTitle } from '@/components/ui/Panel';

type WinterAuraRewardProp = { grantId: string; pendingFirstView: boolean };

type Props = {
  initialState: AchievementsStateView;
  winterAuraReward?: WinterAuraRewardProp | null;
};

type Filter = 'all' | 'earned' | 'in_progress' | 'locked';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'earned', label: 'Полученные' },
  { id: 'in_progress', label: 'В процессе' },
  { id: 'locked', label: 'Ещё закрыты' },
];

function pct(progress: number, threshold: number): number {
  if (threshold <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((progress / threshold) * 100)));
}

function nextTier(item: AchievementItemView) {
  return item.tiers.find((t) => !t.earned) ?? item.tiers[item.tiers.length - 1] ?? null;
}

function isLockedSecret(item: AchievementItemView): boolean {
  return item.secret && !item.highestTier;
}

function Badge({ item }: { item: AchievementItemView }) {
  const [broken, setBroken] = useState(false);
  const lockedSecret = isLockedSecret(item);
  const src = achievementBadgeSrc(item.id, item.highestTier);
  const tierClass = item.highestTier ? `achievement-badge--${item.highestTier}` : 'achievement-badge--locked';

  if (lockedSecret) {
    return (
      <div className={`achievement-badge ${tierClass}`} aria-hidden="true">
        <span className="achievement-badge__fallback">?</span>
      </div>
    );
  }

  return (
    <div className={`achievement-badge ${tierClass}`} aria-hidden="true">
      {!broken ? (
        <Image
          src={src}
          alt=""
          width={96}
          height={96}
          className="achievement-badge__img"
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="achievement-badge__fallback">{item.highestTier ? '🏆' : '○'}</span>
      )}
    </div>
  );
}

function TierLadder({ item }: { item: AchievementItemView }) {
  const lockedSecret = isLockedSecret(item);
  if (lockedSecret) return null;
  return (
    <div className="achievement-tiers" aria-label="Уровни и награды">
      {item.tiers.map((tier) => (
        <div
          key={tier.tier}
          className={`achievement-tier ${tier.earned ? 'achievement-tier--earned' : ''} achievement-tier--${tier.tier}`}
          title={tier.earned && tier.earnedAt ? `Получено: ${new Date(tier.earnedAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })}` : `Порог: ${tier.threshold}`}
        >
          <div className="achievement-tier__head">
            <span className="achievement-tier__name">{ACHIEVEMENT_TIER_LABELS[tier.tier]}</span>
            <span className="achievement-tier__threshold">{tier.threshold}</span>
          </div>
          <div className="achievement-tier__reward">{formatAchievementReward(tier.reward)}</div>
        </div>
      ))}
    </div>
  );
}

function AchievementCard({ item, winterAuraReward }: { item: AchievementItemView; winterAuraReward?: WinterAuraRewardProp | null }) {
  const lockedSecret = isLockedSecret(item);
  if (!lockedSecret && item.id === SECRET_HUNTER_ID && item.highestTier) {
    return <SecretHunterCard item={item} tier={item.highestTier} winterAuraReward={winterAuraReward} />;
  }
  const earned = !!item.highestTier;
  const target = nextTier(item);
  const targetThreshold = target?.threshold ?? 0;
  const shownProgress = lockedSecret ? 0 : item.progress;
  const progressLabel = lockedSecret ? 'Скрыто' : target ? `${Math.min(item.progress, targetThreshold)} / ${targetThreshold}` : `${item.progress}`;
  const progressPct = lockedSecret ? 0 : target ? pct(item.progress, targetThreshold) : 100;
  const nextReward = !lockedSecret && target && !target.earned ? formatAchievementReward(target.reward) : null;

  return (
    <article className={`achievement-card ${earned ? 'achievement-card--earned' : ''} ${lockedSecret ? 'achievement-card--secret-locked' : ''}`}>
      <div className="achievement-card__top">
        <Badge item={item} />
        <div className="achievement-card__main">
          <div className="achievement-card__chips">
            {earned && item.highestTier ? (
              <span className={`chip chip--tier chip--tier-${item.highestTier}`}>{ACHIEVEMENT_TIER_LABELS[item.highestTier]}</span>
            ) : (
              <span className="chip chip--muted">{lockedSecret ? 'Секрет' : 'Не получено'}</span>
            )}
            {item.isNew ? <span className="chip chip--positive">Новое</span> : null}
            <span className="chip chip--muted">{item.scope === 'seasonal' ? 'Сезон' : 'За всё время'}</span>
          </div>
          <h3 className="achievement-card__title">{item.title}</h3>
          <p className="achievement-card__desc">
            {lockedSecret ? 'Открой это достижение, чтобы увидеть условие и награду.' : item.description}
          </p>
        </div>
      </div>

      {!lockedSecret ? (
        <>
          <div className="achievement-progress">
            <div className="achievement-progress__meta">
              <span>{earned && !item.tiers.some((t) => !t.earned) ? 'Все уровни получены' : 'Прогресс'}</span>
              <span>{progressLabel}</span>
            </div>
            <div className="achievement-progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={targetThreshold || 100} aria-valuenow={Math.min(shownProgress, targetThreshold || shownProgress)}>
              <div className="achievement-progress__fill" style={{ width: `${progressPct}%` }} />
            </div>
            {nextReward ? <div className="achievement-progress__next">Следующая награда: {nextReward}</div> : null}
          </div>
          <TierLadder item={item} />
        </>
      ) : (
        <div className="achievement-card__secret-note">Условие, прогресс и награды скрыты до получения.</div>
      )}
    </article>
  );
}

export function AchievementsScreen({ initialState, winterAuraReward }: Props) {
  const [marked, setMarked] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    if (marked || !initialState.isOwner || initialState.unseenCount <= 0) return;
    setMarked(true);
    // A pending Hunter cinematic owns acknowledgement of its grant. The list
    // must not silently consume it before the player sees or skips the scene.
    const otherGrants = winterAuraReward?.pendingFirstView
      ? initialState.recentGrants.filter(grant => grant.isNew && grant.id !== winterAuraReward.grantId).map(grant => grant.id)
      : undefined;
    void markMyAchievementUnlocksSeenAction(otherGrants).catch(() => {
      setMarked(false);
    });
  }, [initialState.isOwner, initialState.unseenCount, initialState.recentGrants, marked, winterAuraReward]);

  const earnedCount = initialState.achievements.filter((a) => !!a.highestTier).length;
  const totalCount = initialState.achievements.length;

  const filtered = useMemo(() => {
    return initialState.achievements.filter((item) => {
      const earned = !!item.highestTier;
      const lockedSecret = isLockedSecret(item);
      if (filter === 'earned') return earned;
      if (filter === 'in_progress') return !earned && !lockedSecret && item.progress > 0;
      if (filter === 'locked') return !earned;
      return true;
    });
  }, [filter, initialState.achievements]);

  const groups = useMemo(() => groupAchievementsByCategory(filtered), [filtered]);

  if (!initialState.canView) {
    return <Notice>Достижения этого игрока скрыты настройками приватности.</Notice>;
  }

  if (totalCount === 0) {
    return <EmptyState title="Пока нет достижений" text="Когда появится активность в игре, здесь начнёт отображаться ваш прогресс." />;
  }

  return (
    <div className="achievements-screen">
      <div className="stats achievements-stats">
        <div className="stat">
          <div className="stat__label">Получено</div>
          <div className="stat__value stat__value--lime">{earnedCount}</div>
          <div className="card__meta">из {totalCount}</div>
        </div>
        <div className="stat">
          <div className="stat__label">В процессе</div>
          <div className="stat__value">{initialState.achievements.filter((a) => !a.highestTier && !isLockedSecret(a) && a.progress > 0).length}</div>
          <div className="card__meta">уже есть прогресс</div>
        </div>
        <div className="stat">
          <div className="stat__label">Новые</div>
          <div className="stat__value">{initialState.unseenCount}</div>
          <div className="card__meta">ещё не просмотрены</div>
        </div>
      </div>

      <div className="achievements-filters" role="tablist" aria-label="Фильтр достижений">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            className={`btn btn--sm ${filter === f.id ? '' : 'btn--ghost'}`}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {groups.length === 0 ? (
        <EmptyState title="Ничего не найдено" text="В этом фильтре пока нет достижений." />
      ) : (
        groups.map((group) => (
          <section key={group.category} className="achievements-group">
            <SectionTitle>{group.label}</SectionTitle>
            <div className="achievements-grid">
              {group.items.map((item) => (
                <AchievementCard key={item.id} item={item} winterAuraReward={winterAuraReward} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
