'use client';

import { useEffect, useMemo, useState } from 'react';
import { markMyAchievementUnlocksSeenAction } from '@/lib/actions/achievements';
import { ACHIEVEMENT_CATEGORY_LABELS, groupAchievementsByCategory } from '@/lib/achievements/ui';
import type { AchievementItemView, AchievementTier, AchievementsStateView } from '@/lib/types';
import { EmptyState, Notice, SectionTitle } from '@/components/ui/Panel';

type Props = {
  initialState: AchievementsStateView;
};

const TIER_LABELS: Record<AchievementTier, string> = {
  bronze: 'Бронза',
  silver: 'Серебро',
  gold: 'Золото',
  diamond: 'Алмаз',
};

const TIER_CHIP_CLASS: Record<AchievementTier, string> = {
  bronze: 'chip--muted',
  silver: 'chip--info',
  gold: 'chip--warning',
  diamond: 'chip--positive',
};

function pct(progress: number, threshold: number): number {
  if (threshold <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((progress / threshold) * 100)));
}

function nextThreshold(item: AchievementItemView): number | null {
  const next = item.tiers.find((t) => !t.earned);
  return next?.threshold ?? item.tiers[item.tiers.length - 1]?.threshold ?? null;
}

function AchievementCard({ item }: { item: AchievementItemView }) {
  const target = nextThreshold(item);
  const progressLabel = target ? `${Math.min(item.progress, target)} / ${target}` : `${item.progress}`;
  const progressPct = target ? pct(item.progress, target) : 100;
  const lockedSecret = item.secret && !item.highestTier;
  const earned = !!item.highestTier;

  return (
    <article className="card" style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
            <h3 className="card__title" style={{ margin: 0 }}>{item.title}</h3>
            {earned ? <span className={`chip ${item.highestTier ? TIER_CHIP_CLASS[item.highestTier] : 'chip--muted'}`}>{item.highestTier ? TIER_LABELS[item.highestTier] : 'Получено'}</span> : <span className="chip chip--muted">Не получено</span>}
            {item.isNew ? <span className="chip chip--positive">Новое</span> : null}
          </div>
          <div className="card__meta">
            {ACHIEVEMENT_CATEGORY_LABELS[item.category]} · {item.scope === 'seasonal' ? 'Сезонное' : 'За всё время'}
            {item.secret ? ' · Секретное' : ''}
          </div>
        </div>
        <div style={{ fontSize: 24, lineHeight: 1 }} aria-hidden="true">
          {lockedSecret ? '🔒' : earned ? '🏆' : '○'}
        </div>
      </div>

      <p className="card__text" style={{ margin: 0 }}>
        {item.description}
      </p>

      {!lockedSecret ? (
        <>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, opacity: 0.8, marginBottom: 6 }}>
              <span>Прогресс</span>
              <span>{progressLabel}</span>
            </div>
            <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  background: earned ? 'var(--lime, #c8f25a)' : 'rgba(255,255,255,0.55)',
                  transition: 'width 180ms ease',
                }}
              />
            </div>
          </div>

          {item.tiers.length > 0 ? (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {item.tiers.map((tier) => (
                <span
                  key={tier.tier}
                  className={`chip ${tier.earned ? TIER_CHIP_CLASS[tier.tier] : 'chip--muted'}`}
                  title={tier.earned && tier.earnedAt ? `Получено: ${new Date(tier.earnedAt).toLocaleString('ru-RU')}` : `Порог: ${tier.threshold}`}
                  style={!tier.earned ? { opacity: 0.55 } : undefined}
                >
                  {TIER_LABELS[tier.tier]} {tier.threshold}
                </span>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <div className="card__meta" style={{ opacity: 0.75 }}>
          Условие и прогресс скрыты до получения.
        </div>
      )}
    </article>
  );
}

export function AchievementsScreen({ initialState }: Props) {
  const [marked, setMarked] = useState(false);

  useEffect(() => {
    if (marked || !initialState.isOwner || initialState.unseenCount <= 0) return;
    setMarked(true);
    void markMyAchievementUnlocksSeenAction().catch(() => {
      setMarked(false);
    });
  }, [initialState.isOwner, initialState.unseenCount, marked]);

  const groups = useMemo(() => groupAchievementsByCategory(initialState.achievements), [initialState.achievements]);
  const earnedCount = initialState.achievements.filter((a) => !!a.highestTier).length;
  const totalCount = initialState.achievements.length;

  if (!initialState.canView) {
    return <Notice>Достижения этого игрока скрыты настройками приватности.</Notice>;
  }

  if (totalCount === 0) {
    return <EmptyState title="Нет достижений" text="Достижения появятся позже, когда начнётся активность." />;
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="stats">
        <div className="stat">
          <div className="stat__label">Получено</div>
          <div className="stat__value stat__value--lime">{earnedCount}</div>
          <div className="card__meta">из {totalCount}</div>
        </div>
        <div className="stat">
          <div className="stat__label">Новые</div>
          <div className="stat__value">{initialState.unseenCount}</div>
          <div className="card__meta">не просмотрены</div>
        </div>
        <div className="stat">
          <div className="stat__label">Приватность</div>
          <div className="stat__value" style={{ fontSize: 20 }}>
            {initialState.privacyMode === 'public' ? 'Публично' : initialState.privacyMode === 'hidden' ? 'Скрыто' : 'Витрина'}
          </div>
          <div className="card__meta">{initialState.isOwner ? 'ваш профиль' : 'профиль игрока'}</div>
        </div>
      </div>

      {groups.map((group) => (
        <section key={group.category} style={{ display: 'grid', gap: 12 }}>
          <SectionTitle>{group.label}</SectionTitle>
          <div className="grid grid--two">
            {group.items.map((item) => (
              <AchievementCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
