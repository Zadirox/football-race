import type { MatchView } from '@/lib/types';

export type LiveImpactView = {
  id:string; kickoff:string; fixture:string; cardId:string; playerId:string; inLineup:boolean;
  matchStatus?:MatchView['status'];
  state:'scheduled'|'waiting'|'live'|'ft'|'confirming'|'confirmed'|'awarded'|'unavailable'|'unlinked'|'not_played'|'on_bench';
  updatedAt:string|null; multiplier:number|null;
  previewPoints?:number|null; partial?:boolean; awardedPoints?:number|null; zeroConfirmed?:boolean;
  rating:number|null; minutes:number|null; goals:number|null; assists:number|null; shots:number|null; shotsTotal:number|null;
  keyPasses:number|null; dribblesWon:number|null; tacklesWon:number|null; interceptions:number|null;
  clearances:number|null; saves:number|null; penaltiesSaved:number|null;
};
export function liveImpactLabel(view:LiveImpactView) {
  const labels={
    scheduled:'Матч ещё не начался',waiting:'Ожидаем статистику',
    live:'LIVE · Предварительный импакт',ft:'FT · Предварительный импакт',
    confirming:'Ожидает подтверждения',confirmed:'Импакт подтверждён',
    awarded:'Бонус начислен',unlinked:'Статистика пока недоступна',unavailable:'Статистика пока недоступна',
    not_played:'Не сыграл в матче',on_bench:'Пока не вышел на поле',
  };
  const time=view.updatedAt?new Date(view.updatedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'}):null;
  return [labels[view.state],view.multiplier===null?null:'×'+view.multiplier.toLocaleString('ru-RU'),time?time+' МСК':null].filter(Boolean).join(' · ');
}
