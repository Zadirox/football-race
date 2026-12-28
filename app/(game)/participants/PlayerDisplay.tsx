import type { CSSProperties } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { ChristmasIdentityLayers } from '@/components/art12/ChristmasIdentityLayers';
import { avatarColor } from '@/lib/avatar';
import type { PlayerView } from '@/lib/types';
import styles from './player-display.module.css';

const roleLabels = {admin:'Админ',player:'Игрок',spectator:'Зритель'} as const;
const diceKinds = [
  {tier:'gold',name:'Золотые кубики'}, {tier:'silver',name:'Серебряные кубики'},
  {tier:'bronze',name:'Бронзовые кубики'}, {tier:'wood',name:'Деревянные кубики'},
] as const;

export function PlayerMedallion({player,large=false}: {player:Pick<PlayerView,'nickname'|'avatarUrl'|'christmasEquipment'>;large?:boolean}) {
  return <div aria-hidden="true" className={styles.medallion} data-large={large}
    style={{'--player-light':avatarColor(player.nickname,0),'--player-rim':avatarColor(player.nickname,1)} as CSSProperties}>
    <Avatar nickname={player.nickname} avatarUrl={player.avatarUrl} size={large?'lg':'md'} />
    <ChristmasIdentityLayers equipment={player.christmasEquipment} large={large}/>
    {large&&<svg className={styles.medallionCoin} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-1.6 4.65h-4.8L8 10l4-3Zm0 0V3m4 7 4.25-1.2m-5.8 5.85 2.4 4.95m-7.25-4.95-2.4 4.95M8 10 3.75 8.8"/>
    </svg>}
  </div>;
}

export function PlayerRole({role}: {role:PlayerView['role']}) {
  return <span className={styles.role} data-role={role}>{roleLabels[role]}</span>;
}

export function PlayerDice({dice,large=false}: {dice:PlayerView['dice'];large?:boolean}) {
  return <ul className={styles.dice} data-large={large} aria-label="Запас кубиков">
    {diceKinds.map(({tier,name})=>{
      const count=dice?.[tier]; const label=typeof count==='number'&&Number.isFinite(count)?count:'—';
      return <li key={tier} aria-label={`${name}: ${label}`} data-tier={tier}>
        <img src={`/art/reward/details/dice-${tier}.webp`} alt="" width={32} height={32} loading="lazy" decoding="async" />
        <span aria-hidden="true">×{label}</span>
      </li>;
    })}
  </ul>;
}
