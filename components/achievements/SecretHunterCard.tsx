'use client';

import Image from 'next/image';
import { useId } from 'react';
import type { AchievementItemView, AchievementTier } from '@/lib/types';
import { ACHIEVEMENT_TIER_LABELS, achievementBadgeSrc } from '@/lib/achievements/ui';
import { ChristmasThiefReward } from '@/components/christmas-thief/ChristmasThiefReward';
import '../winter-scenes/fonts.css';
import './secret-hunter-card.css';

type Props = {
  item: AchievementItemView;
  tier: AchievementTier;
  winterAuraReward?: { grantId: string; pendingFirstView: boolean } | null;
};

export function SecretHunterCard({ item, tier, winterAuraReward }: Props) {
  const titleId = useId();
  const total = item.tiers.at(-1)?.threshold ?? 8;
  const wins = Math.max(0, Math.min(total, item.progress));
  const next = item.tiers.find(level => !level.earned);
  const completed = !next;

  return (
    <article className="sh-hunter" data-tier={tier} data-testid="secret-hunter-card" aria-labelledby={titleId}>
      <div className="sh-hunter__body">
        <div className="sh-hunter__insignia" aria-hidden="true">
          <span className="sh-hunter__orbit" />
          <Image unoptimized draggable={false} src={achievementBadgeSrc(item.id, tier)} alt="" width={128} height={128} />
          <span className="sh-hunter__stamp">АРХИВ · {String(wins).padStart(2, '0')}</span>
        </div>
        <div className="sh-hunter__copy">
          <p className="sh-hunter__kicker">ЗИМНЯЯ СТОЛИЦА <span /> СЕКРЕТНОЕ ДОСЬЕ</p>
          <h3 id={titleId}>{item.title}</h3>
          <div className="sh-hunter__status">
            <strong>{ACHIEVEMENT_TIER_LABELS[tier]}</strong>
            <span>{completed ? 'Все тайны раскрыты' : `Следующий уровень: ${ACHIEVEMENT_TIER_LABELS[next.tier]} · ${next.threshold}/${total}`}</span>
            {item.isNew && <span className="sh-hunter__new">Новое</span>}
          </div>
          <div className="sh-hunter__progress">
            <div className="sh-hunter__progress-label"><span>Победы в испытаниях</span><strong>{wins}/{total}</strong></div>
            <div className="sh-hunter__progress-track" role="progressbar" aria-label="Победы в испытаниях" aria-valuemin={0} aria-valuemax={total} aria-valuenow={wins}>
              {Array.from({ length: total }, (_, i) => <i key={i} data-earned={String(i < wins)} />)}
            </div>
          </div>
          <ol className="sh-hunter__ladder" aria-label="Пороги уровней">
            {item.tiers.map(level => <li key={level.tier} data-earned={String(level.earned)} aria-current={level.tier === tier ? 'step' : undefined}>
              <span>{ACHIEVEMENT_TIER_LABELS[level.tier]}</span>
              <strong>{level.threshold}/{total}</strong>
            </li>)}
          </ol>
        </div>
      </div>
      <footer className="sh-hunter__footer">
        <div><p>{completed ? 'ЭКСКЛЮЗИВНАЯ НАГРАДА' : `ЭКСКЛЮЗИВНАЯ НАГРАДА · ${total}/${total}`}</p><strong>{winterAuraReward ? 'Аура «Похититель Рождества»' : 'Награда запечатана'}</strong></div>
        {completed && winterAuraReward && <ChristmasThiefReward {...winterAuraReward} />}
      </footer>
    </article>
  );
}
