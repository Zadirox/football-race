'use client';

import { useState } from 'react';
import { DreamTransferFace } from './dream-transfer/DreamTransferFace';
import type { OwnedCardView } from '@/lib/types';
import { RARITY_LABEL_RU, ROLE_LABEL_RU, teamFlag } from '@/lib/game/cards-ui';
import { portraitImgStyle } from '@/lib/cards/portrait-frame';
import styles from './fut-card.module.css';

export type FutCardVariant = 'fut' | 'premium';
export type FutCardPalette = 'fut' | 'lux';
export type FutCardSize = 'sm' | 'md' | 'lg';

type Props = {
  card: OwnedCardView;
  variant?: FutCardVariant;
  palette?: FutCardPalette;
  size?: FutCardSize;
  interactive?: boolean;
  className?: string;
  winterTrim?: boolean;
};

const RARITY_CLASS: Record<OwnedCardView['rarity'], string> = {
  common: styles.rarityCommon ?? '',
  rare: styles.rarityRare ?? '',
  epic: styles.rarityEpic ?? '',
  legend: styles.rarityLegend ?? '',
};

const VARIANT_CLASS: Record<FutCardVariant, string> = {
  fut: styles.variantFut ?? '',
  premium: styles.variantPremium ?? '',
};

const PALETTE_CLASS: Record<FutCardPalette, string> = {
  fut: styles.palFut ?? '',
  lux: styles.palLux ?? '',
};

const SIZE_CLASS: Record<FutCardSize, string> = {
  sm: styles.sizeSm ?? '',
  md: '',
  lg: styles.sizeLg ?? '',
};

export function FutCard({
  card,
  variant = 'fut',
  palette = 'fut',
  size = 'md',
  interactive = true,
  className,
  winterTrim = false,
}: Props) {
  const [flipped, setFlipped] = useState(false);
  const isClub = card.setKind === 'club';
  const team = isClub
    ? (card.clubName || card.nationalTeam || 'Клуб')
    : (card.nationalTeam || 'Национальная');
  const flag = isClub ? null : teamFlag(card.nationalTeam, card.nationalTeamSlug);
  const pos = ROLE_LABEL_RU[card.roleGroup] ?? card.roleGroup;
  const rarityLabel = RARITY_LABEL_RU[card.rarity];
  const edition = card.christmasIcon;
  const positionLabel = edition && card.position && card.position.length <= 6 ? card.position : pos;

  const toggleFlip = () => {
    if (interactive) setFlipped((v) => !v);
  };

  return (
    <article
      className={[
        styles.card,
        VARIANT_CLASS[variant],
        PALETTE_CLASS[palette],
        RARITY_CLASS[card.rarity],
        SIZE_CLASS[size],
        interactive ? styles.interactive : '',
        flipped ? styles.flipped : '',
        card.christmasIcon ? styles.christmasIcon : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={edition&&flipped?`CHRISTMAS ICONS 2027, для ${edition.ownerLabel}, ${edition.date}`:`${card.playerName}, ${team}, ${rarityLabel}, рейтинг ${card.rating}${edition ? ", CHRISTMAS ICONS 2027" : ""}${edition&&!interactive?`, для ${edition.ownerLabel}, ${edition.date}`:""}`}
      title={edition&&!interactive?`Для ${edition.ownerLabel} · ${edition.date}`:undefined}
      data-christmas-icon={edition ? "true" : undefined}
      data-christmas-side={edition ? (flipped ? "back" : "front") : undefined}
      onClick={toggleFlip}
      onKeyDown={(e) => {
        if (!interactive) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleFlip();
        }
      }}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
    >
      <div className={styles.flipWrap}>
        <div className={styles.inner} aria-hidden={edition&&flipped?true:undefined}>
          <div className={styles.texture} aria-hidden="true" />
          <div className={styles.glowOrb} aria-hidden="true" />
          <div className={styles.shine} aria-hidden="true" />
          <div className={styles.frame} aria-hidden="true" />
          <div className={styles.ornament} aria-hidden="true" />
          {winterTrim && <span className={styles.winterTrim} aria-hidden="true" />}
          {edition && <div className={styles.iconSeal} title="CHRISTMAS ICONS 2027">
            <strong>ICONS</strong><small>2027</small>
          </div>}

          <div className={styles.top}>
            <div className={styles.rating}>{card.rating}</div>
            <div className={styles.pos} title={edition ? card.position ?? pos : undefined}>{positionLabel}</div>
            <div className={styles.divider} aria-hidden="true" />
            <div className={styles.flag} title={team} aria-label={team}>
              {isClub ? (
                <svg className={styles.clubMark} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M12 2l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V5l7-3z" fill="currentColor" opacity="0.22" />
                  <path d="M12 2l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V5l7-3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                  <path d="M8.2 12.1l2.4 2.5 5.2-5.3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : flag}
            </div>
          </div>

          <div className={styles.portraitWrap}>
            {card.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className={styles.portrait}
                src={card.photoUrl}
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
                style={portraitImgStyle(card.photoUrl)}
              />
            ) : (
              <div className={styles.portraitPlaceholder} aria-hidden="true" />
            )}
          </div>

          <div className={styles.bottom}>
            <div className={styles.name} title={card.playerName}>{card.playerName}</div>
            <div className={styles.meta} title={`${team} · ${rarityLabel}`}>
              <span className={styles.teamName}>{team}</span>
              {edition?<span className={styles.iconRarity} role="img" aria-label={rarityLabel} title={rarityLabel}/>:<>
                <span className={styles.metaSep} aria-hidden="true"> · </span>
                <span className={styles.rarityText}>{rarityLabel}</span>
              </>}
            </div>
          </div>
          {process.env.NEXT_PUBLIC_FR_DREAM_TRANSFERS_2027 === '1' && edition ? (
            <DreamTransferFace card={card} active={!flipped} size={size} />
          ) : null}
        </div>

        <div className={styles.back} aria-hidden={edition?!flipped:true}>
          <div className={styles.backPattern} />
          <div className={styles.backGlow} />
          <div className={styles.backFrame} />
          {edition ? <div className={styles.iconReverseContent}>
            <div className={styles.iconReverseTitle}><strong>CHRISTMAS<br/>ICONS</strong></div>
            <div className={styles.iconSignature}>
              <small>Для</small>
              <strong title={edition.ownerLabel}>{edition.ownerLabel}</strong>
              <time dateTime="2027-01-01">{edition.date}</time>
            </div>
          </div> : <div className={styles.backCenter}>
            <div className={styles.backEmblem}>FR</div>
            <div className={styles.backTitle}>FOOTBALL RACE</div>
            <div className={styles.backSub}>{rarityLabel}</div>
            <div className={styles.backTeam}>{team}</div>
            <div className={styles.backOvr}>{card.rating}</div>
          </div>}
        </div>
      </div>
    </article>
  );
}
