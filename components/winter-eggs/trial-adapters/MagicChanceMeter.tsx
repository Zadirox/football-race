'use client';

import {useId,type CSSProperties} from 'react';
import styles from './magic-core-hotspot.module.css';

export type MagicChancePresentation = {
  remaining:number;
  max:number;
  availableAt:number|null;
  completed:boolean;
  active?:boolean;
};
export type MagicChanceTransition = {kind:'spend'|'recover';from:number;to:number} | null;

/** Шансы всей серии — отдельны от четырёх кристаллов прочности внутри боя.
 * Визуальный переход вызывается только подтверждённым изменением с сервера. */
export function MagicChanceMeter({chance,transition,compact=false,loading=false,error=false}:{chance:MagicChancePresentation|null;transition:MagicChanceTransition;compact?:boolean;loading?:boolean;error?:boolean}){
  const scope=useId().replace(/:/g,'');
  const exhausted=!!chance&&!chance.completed&&chance.remaining===0;
  const remaining=chance?.remaining;
  const state=chance?.completed?'completed':exhausted?'exhausted':chance?'ready':error?'error':'loading';
  return <section className={compact?styles.chanceCompact:styles.chancePanel} data-testid="magic-chances" data-remaining={remaining??''} data-chance-state={state} data-active={chance?.active?'true':'false'} aria-label="Шансы испытания">
    <div className={styles.chanceCrystals} aria-hidden="true">{[1,2,3].map(i=>{
      const available=!!chance&&!chance.completed&&i<=chance.remaining;
      const spent=!!chance&&!chance.completed&&!available;
      const animated=transition?.kind==='spend'&&i>transition.to&&i<=transition.from?'spend':transition?.kind==='recover'&&i<=transition.to?'recover':undefined;
      const id=`${scope}-${i}`;
      return <i key={i} className={styles.chanceCrystal} data-testid={`magic-chance-${i}`} data-state={chance?.completed?'completed':available?'available':spent?'spent':'unknown'} data-transition={animated} style={{'--mc-chance-index':i} as CSSProperties}>
        <svg viewBox="0 0 42 56" fill="none"><defs><linearGradient id={`${id}-ice`} x1="7" y1="4" x2="35" y2="54" gradientUnits="userSpaceOnUse"><stop stopColor="#e3ffff"/><stop offset=".40" stopColor="#8feafb"/><stop offset=".75" stopColor="#337caa"/><stop offset="1" stopColor="#b3f3ff"/></linearGradient><linearGradient id={`${id}-ash`} x1="0" y1="0" x2="42" y2="56" gradientUnits="userSpaceOnUse"><stop stopColor="#82939f"/><stop offset=".55" stopColor="#26343f"/><stop offset="1" stopColor="#465663"/></linearGradient><linearGradient id={`${id}-gold`} x1="0" y1="0" x2="42" y2="56" gradientUnits="userSpaceOnUse"><stop stopColor="#fcf0c7"/><stop offset="1" stopColor="#c49d59"/></linearGradient></defs>
          <path className={styles.chanceBase} d="M21 2 38 18 39 36 21 54 3 35 4 17Z" fill={`url(#${id}-${chance?.completed?'gold':available?'ice':'ash'})`} stroke={chance?.completed?'#ffebc0':available?'#c5fcff':'#8c9ca777'} strokeWidth="1.25"/>
          <g className={styles.chanceGem}><path d="M21 2 13 19 14 35 21 54 27 35 29 18Z" fill={available?'#dcfbff':'#72828c'} fillOpacity={available?.59:.16}/><path d="M4 17 13 19 21 2M29 18 38 18 21 2M13 19 29 18 27 35 14 35Z" stroke={available?'#fbffff':'#9aa7ad'} strokeOpacity={available?.75:.22} strokeWidth=".8"/><path d="M3 35 14 35 21 54 27 35 39 36" stroke="white" strokeOpacity=".23" strokeWidth=".75"/></g>
          {spent&&<path d="m21 2 2 13-9 13 12 6-5 20M14 28 3 35M26 34l13 2" className={styles.chanceCrack} stroke="#080f1c" strokeWidth="2.6" strokeLinejoin="bevel"/>}
          {chance?.completed&&<path d="m12 28 6 6 13-15" stroke="#5d4b28" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>}
          <g className={styles.chanceDebris} fill="#b7f4ff"><path d="m1 18 7-5-3 10Z"/><path d="m31 7 6 1-3 8Z"/><path d="m36 40 5 4-9 2Z"/><path d="m8 45 4 8-8-4Z"/></g>
        </svg>
      </i>;
    })}</div>
    <div className={styles.chanceCaption} aria-live="polite"><span>{chance?.completed?'ИСПЫТАНИЕ ПРОЙДЕНО':'ШАНСЫ СЕРИИ'}</span><strong data-testid="magic-chance-status">{chance?.completed?'Победа сохранена':chance?`${chance.remaining} / ${chance.max}`:error?'Нет связи':'Проверяем…'}</strong>{!compact&&<small>{chance?.completed?'Новое прохождение не требуется.':exhausted?'Ядро исчерпало все три шанса.':chance?'Поражение расходует один шанс. После третьего — 4 часа восстановления.':loading?'Получаем состояние с сервера.':'Состояние ещё не подтверждено.'}</small>}</div>
  </section>;
}
