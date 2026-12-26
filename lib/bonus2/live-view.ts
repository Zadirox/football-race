export type LiveImpactView = {
  id:string; kickoff:string; fixture:string; cardId:string; playerId:string; inLineup:boolean;
  state:'scheduled'|'waiting'|'live'|'ft'|'confirming'|'confirmed'|'awarded'|'unavailable'|'unlinked';
  updatedAt:string|null; multiplier:number|null;
  rating:number|null; minutes:number|null; goals:number|null; assists:number|null; shots:number|null; shotsTotal:number|null;
  keyPasses:number|null; dribblesWon:number|null; tacklesWon:number|null; interceptions:number|null;
  clearances:number|null; saves:number|null; penaltiesSaved:number|null;
};
export function liveImpactLabel(view:LiveImpactView) {
  const labels={
    scheduled:'Матч ещё не начался',waiting:'Ожидаем индивидуальную статистику',
    live:'LIVE · предварительный импакт',ft:'FT · предварительный итог',
    confirming:'Ожидаем независимое подтверждение',confirmed:'Импакт подтверждён',
    awarded:'Очки начислены',unlinked:'Привязка футболиста не подтверждена',unavailable:'Статистика временно недоступна',
  };
  const time=view.updatedAt?new Date(view.updatedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'}):null;
  return [labels[view.state],view.multiplier===null?null:'×'+view.multiplier.toLocaleString('ru-RU'),time?time+' МСК':null].filter(Boolean).join(' · ');
}
