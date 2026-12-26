import { describe,expect,it } from 'vitest';
import { matchBonusCard } from '../../app/(game)/matches/match-bonus-view';
import { previewImpact } from '../../lib/bonus2/impact-preview';
import { liveImpactLabel,type LiveImpactView } from '../../lib/bonus2/live-view';
import { didNotEnter,readProtocol } from '../../lib/bonus2/live-impact';
import { normalizeLineupPlayer } from '../../lib/bonus2/performance/normalize';
import type { LineupSlotView } from '../../lib/types';

const slot:LineupSlotView={matchId:'m',slot:'OF1',card:null,bonusAwarded:false,bonusPoints:null};
const view=(state:LiveImpactView['state'],other:Partial<LiveImpactView>={})=>({
  id:'m',state,updatedAt:null,multiplier:null,...other,
}) as LiveImpactView;
const counters={minutesPlayed:24,rating:7,goals:0,assists:0,saves:0,tacklesWon:0,shotsOnTarget:0,dribblesWon:0};
const stats=(change:Record<string,unknown>={})=>normalizeLineupPlayer({kind:1,statistics:{...counters,...change}});
describe('Предварительный бонус B23.2',()=>{
  it('использует редкость, существующий множитель и округление по исходному снимку',()=>{
    expect(previewImpact(stats({goals:1}),'FWD','rare',1.25)).toEqual({multiplier:1.5,points:56,partial:false});
    expect(previewImpact(stats(),'FWD','common',null)).toEqual({multiplier:1,points:null,partial:false});
  });
  it('возвращает только доказанный уровень при неполных данных',()=>{
    expect(previewImpact(stats({goals:1,assists:null}),'FWD','common',1.25)).toEqual({multiplier:1.5,points:38,partial:true});
    expect(previewImpact(stats({rating:null,goals:null}),'FWD','common',1.25)).toEqual({multiplier:null,points:null,partial:true});
  });
  it('различает ожидание, техническую недоступность и отсутствие выхода',()=>{
    expect(liveImpactLabel(view('unlinked'))).toBe('Статистика пока недоступна');
    expect(liveImpactLabel(view('on_bench'))).toBe('Пока не вышел на поле');
    expect(liveImpactLabel(view('not_played'))).toBe('Не сыграл в матче');
    expect(didNotEnter({kind:1,statistics:null})).toBe(true);
    expect(didNotEnter({kind:1,subInTime:'66',statistics:null})).toBe(false);
    expect(didNotEnter({kind:0,statistics:null})).toBe(false);
    expect(didNotEnter({kind:3,missingReason:'listed as missing'})).toBe(true);
    expect(didNotEnter({kind:3})).toBe(false);
    expect(didNotEnter({kind:1,statistics:{minutesPlayed:0,goals:1}})).toBe(false);
  });
  it('сохраняет признак участия отдельно от недоступной статистики',()=>{
    const roster=(side:number,teamId:string)=>({side,teamId,gameId:'m',players:[
      {playerId:side+'a',kind:0,position:'Forward',statistics:counters},
      {playerId:side+'b',kind:1},
      {playerId:side+'c',kind:1,subInTime:'77'},
    ]});
    const result=readProtocol(['m','a','b','1','2'],{status:'OK',data:{lineups:[roster(1,'a'),roster(2,'b')]}});
    expect(result.players.find(p=>p.providerPlayerId==='1b')).toMatchObject({played:false,onBench:true,minutesPlayed:null});
    expect(result.players.some(p=>p.providerPlayerId==='1c')).toBe(false);
  });
  it('разделяет варианты вывода карточки бонуса и не использует предварительные очки как начисленные',()=>{
    expect(matchBonusCard(slot,'NS').label).toBe('Бонус за выступление');
    expect(matchBonusCard(slot,'FT',view('waiting')).points).toBeNull();
    expect(matchBonusCard(slot,'NS',view('live',{matchStatus:'LIVE',multiplier:1,previewPoints:25}))).toMatchObject({label:'Предварительный бонус',final:false,points:25});
    expect(matchBonusCard(slot,'FT',view('ft',{multiplier:1.5,partial:true,previewPoints:38}))).toMatchObject({label:'Неполный предварительный бонус',final:false});
    expect(matchBonusCard(slot,'FT',view('confirming')).label).toBe('Ожидает подтверждения');
    expect(matchBonusCard(slot,'FT',view('ft',{zeroConfirmed:true}))).toMatchObject({final:true,points:0});
    expect(matchBonusCard({...slot,bonusAwarded:true,bonusPoints:27},'FT',view('ft',{previewPoints:55}))).toMatchObject({final:true,points:27});
  });
});
