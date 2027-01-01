import { describe, expect, it } from 'vitest';
import { blankDraft } from '@/lib/squad-expansion/engine';
import { officialAbsences } from '@/lib/squad-expansion/official-absences';
import { describeSquadProtocol, type FrozenCard } from '@/lib/squad-expansion/protocol';
import { normalizeLineupPlayer } from '@/lib/bonus2/performance/normalize';
import { effectiveSquadCard, type Participation } from '@/lib/squad-expansion/paid';

const job = {id:'match',flash:'stats-match',home:'team-a',away:'team-b',stage:1};
const protocol = (player: object, extra: object = {}) => ({ status:'OK', data:{ ...extra,lineups:[
  { side:1,gameId:job.flash,teamId:job.home,players:[player] },
  { side:2,gameId:job.flash,teamId:job.away,players:[{ playerId:'other',kind:0 }] },
] } });
const card = (id: string, playerName = id): FrozenCard => ({
  instanceId:id, playerName, eligible:true, canonicalPlayerId:id, roleGroup:'DEF', rating:80, rarity:'rare', side:'home',
  provider:{ player:id,teamSa:'sa-a',teamLs:'team-a' },
});
const lineup = blankDraft();
lineup.main.DEF='1';
lineup.bench=[{cardId:'2',target:'DEF'},{cardId:'3',target:'DEF'}];
const selected=[card('1','Основной'),card('2','Первый'),card('3','Второй')];
const played = (id: string, minutes: number, position='Defender') => normalizeLineupPlayer(
  {playerId:id,kind:0,position,statistics:{minutesPlayed:minutes,rating:9,goals:2,assists:1}},
  {provider:'sstats_ls',providerMatchId:job.flash,teamId:job.home},
);
const evidence = {flash:job.flash,home:job.home,away:job.away,home_sa:'sa-a',away_sa:'sa-b'};

describe('подтверждение участия для состава 5+2', () => {
  it('платный контур сохраняет выбранного основного и приоритет резерва', () => {
    const status=new Map<string,Participation>([['2','played'],['3','played']]);
    expect(effectiveSquadCard(lineup,'DEF',status)).toBeUndefined();
    status.set('1','played');
    expect(effectiveSquadCard(lineup,'DEF',status)).toBe('1');
    status.set('1','not_played');
    expect(effectiveSquadCard(lineup,'DEF',status)).toBe('2');
    status.delete('2');
    expect(effectiveSquadCard(lineup,'DEF',status)).toBeUndefined();
    status.set('2','not_played');
    expect(effectiveSquadCard(lineup,'DEF',status)).toBe('3');
    status.set('3','not_played');
    expect(effectiveSquadCard(lineup,'DEF',status)).toBeNull();
  });

  it('требует запись об отсутствии, корректный матч и однозначную команду', () => {
    expect(officialAbsences(job,protocol({playerId:1,kind:1}))).toEqual([{player:'1',team:'team-a'}]);
    expect(officialAbsences(job,protocol({playerId:1,kind:1},{partial:true}))).toEqual([]);
    expect(officialAbsences(job,protocol({playerId:'other',kind:1}))).toEqual([]);
    expect(officialAbsences(job,protocol({playerId:1,kind:1,subInTime:89}))).toEqual([]);
    expect(officialAbsences(job,protocol({playerId:1,kind:1,statistics:{minutesPlayed:1}}))).toEqual([]);
  });

  it('при неизвестном участии основы не ставит запасного', () => {
    const rows=describeSquadProtocol(lineup,selected,1,'test',{...evidence,played:[played('2',90)],absences:[]});
    expect(rows[0]).toMatchObject({playerName:'Основной',status:'pending'});
  });

  it('при подтверждённом невыходе соблюдает приоритет и сверяет команду', () => {
    const rows=describeSquadProtocol(lineup,selected,1,'test',{...evidence,played:[played('2',90),played('3',90)],
      absences:[{player:'1',team:'team-a'}]});
    expect(rows[0]).toMatchObject({playerName:'Первый',replacedPlayerName:'Основной',status:'evaluated'});
    expect(rows[0]).not.toHaveProperty('points');
    expect(describeSquadProtocol(lineup,selected,1,'test',{...evidence,played:[played('2',90)],
      absences:[{player:'1',team:'team-b'}]})[0]?.status).toBe('pending');
  });

  it('выход основы сохраняет её место даже при более сильном выступлении резерва', () => {
    const rows=describeSquadProtocol(lineup,selected,1,'test',{...evidence,played:[played('1',1),played('2',90)],absences:[]});
    expect(rows[0]).toMatchObject({playerName:'Основной',status:'evaluated'});
    expect(rows[0]?.replacedPlayerName).toBeUndefined();
  });
});
