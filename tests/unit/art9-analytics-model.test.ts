import { describe, it, expect } from 'vitest';
import { demoPlayers, formPlayers, ledgerItems, scoutingPlayers } from '../../app/(game)/analytics/analytics-art-model';
import type { FootballIntelligencePayload, PlayerFormSummary } from '@/lib/bonus2/football-intelligence/types';
import type { CardBonusReportView } from '@/lib/types';

const form:PlayerFormSummary={
  playerKey:'private-fixture',playerName:'Тестовый игрок',teamName:'Тестовый клуб',position:'FWD',rarity:'legend',
  lastMatches:[{matchKey:'fixture:only',matchLabel:'Матч',opponent:null,playedAt:null,status:'preliminary',minutesPlayed:null,rating:null,position:'FWD',performanceLevel:'x2',performanceMultiplier:2,provisional:true,note:null}],
  averageRating:null,ratingMatchesCount:0,trend:'unknown',trendLabel:'Нет данных',multipliersHistory:[],positionIndicators:[],dataStatus:'partial',dataNotice:'Тестовые данные',
};
const fixture:FootballIntelligencePayload={
 generatedAt:'2026-12-22T00:00:00Z',source:'cached_fixture',sourceLabel:'Тестовые данные',forms:[form],accrualHistory:[],
 reports:{bestPlayers:[],lineupEfficiency:{finalizedSlots:0,totalBasePoints:0,totalFinalPoints:0,avgMultiplier:null,note:''},bonusPointsByPosition:[],multiplierDistribution:[],stability:[],positionHistory:[],factsLabel:''},
 scouting:{upcoming:[],bySlot:{GK:[],OF1:[],OF2:[]},disclaimer:'',dataStatus:'no_confirmed_data'},
};
const realReport:CardBonusReportView={reportId:'r',createdAt:'2026-12-22T00:00:00Z',source:'historical',totalPoints:100,awardedCount:1,
 items:[{reportId:'r',profileId:'me',lineupSlotId:'slot',matchId:'match:real',awarded:true,points:100,cardName:'Настоящий игрок',cardPhotoUrl:null,cardTeamName:null,slot:'OF1',roleGroup:'FWD',rarity:'legend',rating:91,homeTeamName:'A',awayTeamName:'B',kickoffAt:'2026-12-20T00:00:00Z',source:'historical',createdAt:'2026-12-22T00:00:00Z'}]};
describe('ART-9: визуальный адаптер аналитики',()=>{
 it('точный эталонный demo-график и последнее выступление Холанда',()=>{
   const p=demoPlayers()[0]!;
   expect(p.matches.map(m=>m.rating)).toEqual([7.1,6.4,7,7.6,8]);
   expect(p.matches.at(-1)).toMatchObject({base:50,multiplier:2,points:100,goals:2,protocolId:'city-arsenal'});
 });
 it('demo содержит отдельные подтверждения и предварительные матчи',()=>{
   const items=ledgerItems([],true);
   expect(items).toHaveLength(4);
   expect(items.filter(x=>x.status==='confirmed').map(x=>x.points)).toEqual([100,50]);
   expect(items.filter(x=>x.status==='review').every(x=>x.points===null&&x.multiplier===null)).toBe(true);
 });
 it('реальный контур без данных не содержит демонстрационные карточки или начисления',()=>{
   expect(formPlayers(fixture,[],false)).toHaveLength(1);
   const p=formPlayers(fixture,[],false)[0]!;
   expect(p.card).toBeNull();
   expect(p.matches[0]).toMatchObject({rating:null,goals:null,multiplier:null,points:null});
   expect(p.matches[0]?.protocolId).toBeUndefined();
   expect(ledgerItems([],false)).toEqual([]);
   expect(scoutingPlayers(fixture,null,[],false)).toEqual([]);
 });
 it('реальное начисление сохраняет ID и сумму, не вычисляет множитель обратно',()=>{
   expect(ledgerItems([realReport],false)).toMatchObject([{id:'r:slot',points:100,multiplier:null,protocolId:'match:real',source:'historical'}]);
 });
 it('демо не подмешивается в список реальных кандидатов',()=>{
   const report={bySlot:{GK:[],OF1:[],OF2:[{playerKey:'private-fixture',playerName:'Тестовый игрок',teamName:'Тестовый клуб',position:'FWD' as const,reason:'',confidence:'low' as const,upcomingMatch:null,suggestedSlot:'OF2' as const,formTrend:'unknown' as const,avgMultiplier:null,hasConfirmedData:false,cardInstanceId:'owned-id',availableMatchCount:0,nextMatchLabel:null,nextMatchKickoffUtc:null,lockedForNextMatch:false}]},upcomingMatchesConsidered:0,ownedCardsConsidered:1,disclaimer:'',dataStatus:'partial' as const,sourceLabel:'real'};
   expect(scoutingPlayers(fixture,report,[],false).map(p=>p.id)).toEqual(['owned-id']);
 });
});
