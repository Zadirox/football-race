import type { LiveImpactView } from '@/lib/bonus2/live-view';
import type { LineupSlotView, MatchView } from '@/lib/types';

export function matchBonusCard(slot:LineupSlotView, status:MatchView['status'], impact?:LiveImpactView) {
  const phase=impact?.matchStatus??status;
  const awarded=impact?.awardedPoints ?? (slot.bonusAwarded?slot.bonusPoints:null);
  if (awarded!=null && Number.isFinite(awarded)) return {
    label:awarded===0?'Бонус не начислен':'Бонус начислен',
    points:awarded,multiplier:slot.performanceMultiplier??null,final:true,note:null,
  };
  if (impact?.zeroConfirmed || (phase==='FT' && slot.bonusMethod && slot.bonusAwarded===false)) {
    return {label:'Бонус не начислен',points:0,multiplier:null,final:true,note:null};
  }
  if (phase==='NS') return {label:'Бонус за выступление',points:null,multiplier:null,final:false,note:'Расчёт начнётся во время матча.'};
  if (impact?.state==='not_played'||impact?.state==='on_bench') {
    return {
      label:impact.state==='not_played'?'Не сыграл в матче':'Пока не вышел на поле',
      points:null,multiplier:null,final:false,note:null,
    };
  }
  const multiplier=impact?.multiplier??null;
  const points=impact?.previewPoints??null;
  const estimate=multiplier!==null||points!==null;
  const unavailable=impact?.state==='unavailable'||impact?.state==='unlinked';
  const confirmed=impact?.state==='confirmed'||slot.performanceStats?.stable===true;
  const label=confirmed?'Ожидает начисления':impact?.state==='confirming'?'Ожидает подтверждения':
    impact?.partial?'Неполный предварительный бонус':
    estimate?(phase==='FT'?'Предварительный итоговый бонус':'Предварительный бонус'):
    unavailable?'Статистика пока недоступна':'Ожидаем статистику';
  const note=unavailable&&estimate?'Последние доступные данные.':
    estimate&&points===null?'Итоговые очки пока недоступны.':
    points!==null?'Предварительно, ещё не начислено.':
    impact?.partial?'Показателей пока недостаточно.':null;
  return {label,points,multiplier,final:false,note};
}
