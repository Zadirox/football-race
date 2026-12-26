import Link from 'next/link';
import type { LiveImpactView } from '@/lib/bonus2/live-view';
import type { LineupSlotView, MatchView } from '@/lib/types';

import { matchBonusCard } from './match-bonus-view';

const number=new Intl.NumberFormat('ru-RU');

export function MatchBonusPanel({slot,status,impact}:{slot:LineupSlotView;status:MatchView['status'];impact?:LiveImpactView}){
  const card=matchBonusCard(slot,status,impact);
  return <section className={'mc-award'+(card.final?' mc-award--confirmed':'')} aria-label="Бонус за матч">
    <span className="mc-kicker">Бонус за матч</span>
    <div className="mc-award-state" aria-live="polite">
      <strong className="mc-award-label">{card.label}</strong>
      <div className="mc-award-values">
        {card.multiplier!=null&&<span className="mc-mult">×{number.format(card.multiplier)}</span>}
        {card.points!=null&&<strong className="mc-credit">{card.final&&card.points>0?'+':''}{number.format(card.points)} <span>очков</span></strong>}
      </div>
      {card.note&&<p>{card.note}</p>}
    </div>
    <Link href="/analytics?tab=history" className="mc-text-button">В журнал начислений <span aria-hidden="true">›</span></Link>
  </section>;
}
