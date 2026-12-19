import type { ReactNode } from 'react';
import type { FinalPrize } from './reward-final-prize-view';
import styles from './reward-final-prizes.module.css';

export function RewardFinalPrizes({prizes,empty}: {prizes:readonly FinalPrize[];empty?:string}) {
 if(!prizes.length)return empty?<p className={styles.empty}>{empty}</p>:null;
 return <ul className={styles.prizes} data-prize-count={prizes.length}>
  {prizes.map(prize=><li key={prize.key} data-prize-tone={prize.tone} className={styles.prize}>
   <div className={styles.display} aria-hidden="true"><img src={prize.image} alt="" draggable={false}/></div>
   <div className={styles.nameplate}>
    <strong>{prize.label}</strong>
    {prize.note&&<span className={styles.note}>{prize.note}</span>}
    {prize.count!==undefined&&<span className={styles.quantity} aria-label={`Количество: ${prize.count}`}>×{prize.count}</span>}
   </div>
  </li>)}
 </ul>;
}

export function FinalPrizeSet({children,variant='archive'}:{children:ReactNode;variant?:'archive'|'finish'}) {
 return <section className={styles.set} data-prize-set={variant}>{children}</section>;
}
