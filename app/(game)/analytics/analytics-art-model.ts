import type { FootballIntelligencePayload, PlayerFormSummary, PlayerMatchFormEntry } from '@/lib/bonus2/football-intelligence/types';
import type { RealScoutingReport } from '@/lib/bonus2/football-intelligence/real-scouting';
import type { CardBonusReportView, OwnedCardView } from '@/lib/types';

import { liveImpactLabel,type LiveImpactView } from '@/lib/bonus2/live-view';

type Position = PlayerFormSummary['position'];
type ArtStatus = PlayerMatchFormEntry['status'];
export type ArtMatch = {
  id: string; date: string; club: string; score: string | null;
  rating: number | null; minutes: number | null; goals: number | null;
  assists: number | null; shots: number | null; status: ArtStatus;
  multiplier: number | null; base: number | null; points: number | null; note: string;
  protocolId?: string;
};
type ReferenceCard = { id: string; name: string; catalogName: string; club: string; role: string; rating: number; rarity: string };
export type ArtPlayer = {
  id: string; name: string; club: string; position: string; card: ReferenceCard | null;
  ownedCard: OwnedCardView | null; matches: ArtMatch[]; average: number | null;
  next: { club: string; date: string; place: string; status: string } | null;
};
export type LedgerItem = {
  id: string; playerId: string; playerName: string; photo: string | null;
  match: string; date: string; status: 'confirmed'|'review'|'noaward'|'pending';
  multiplier: number | null; points: number | null; reason: string;
  protocolId: string | null; source: 'demo'|'batch'|'historical';
};
const ASSET = '/assets/art5/analytics/people';
export const portrait = (id: string) => `${ASSET}/${id}.webp`;
export const cardImage = (id: string) => `${ASSET}/${id}-card.webp`;
// Exact catalog card metadata from the owner-approved ART-7.5 roster.js.
const REFERENCE: ReferenceCard[] = [
  { id:'haaland',name:'Эрлинг Холанд',catalogName:'Erling Haaland',club:'Манчестер Сити',role:'Центральный нападающий',rating:91,rarity:'Легендарная' },
  { id:'mbappe',name:'Килиан Мбаппе',catalogName:'Kylian Mbappé',club:'Реал Мадрид',role:'Центральный нападающий',rating:91,rarity:'Легендарная' },
  { id:'saka',name:'Букайо Сака',catalogName:'Bukayo Saka',club:'Арсенал',role:'Правый вингер',rating:87,rarity:'Эпическая' },
  { id:'yamal',name:'Ламин Ямаль',catalogName:'Lamine Yamal',club:'Барселона',role:'Правый вингер',rating:90,rarity:'Легендарная' },
  { id:'vinicius',name:'Винисиус Жуниор',catalogName:'Vinícius Júnior',club:'Реал Мадрид',role:'Левый вингер',rating:88,rarity:'Легендарная' },
  { id:'bellingham',name:'Джуд Беллингем',catalogName:'Jude Bellingham',club:'Реал Мадрид',role:'Атакующий полузащитник',rating:90,rarity:'Легендарная' },
  { id:'pedri',name:'Педри',catalogName:'Pedri',club:'Барселона',role:'Центральный полузащитник',rating:90,rarity:'Легендарная' },
];
const norm = (v: string | null | undefined) => (v ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ё/g,'е').trim();
const matchesName = (a: string, b: string) => norm(a) === norm(b);
const clubNames: Record<string,string> = {'manchester city':'манчестер сити','real madrid':'реал мадрид','arsenal':'арсенал','barcelona':'барселона'};
const normClub = (v:string|null|undefined) => clubNames[norm(v)] ?? norm(v);
const pos = (p: Position) => ({GK:'Вратарь',DEF:'Защитник',MID:'Полузащитник',FWD:'Нападающий'})[p];
function referenceCard(name: string, club: string | null): ReferenceCard | null {
  return REFERENCE.find(c => (matchesName(c.name,name)||matchesName(c.catalogName,name)) && normClub(c.club) === normClub(club)) ?? null;
}
function ownedFor(name:string, club:string|null, position:Position, cards:OwnedCardView[]) {
  // Avoid name-only matches: same player can exist in a club and a national set.
  return cards.find(c => matchesName(c.playerName,name)&&normClub(c.clubName??c.nationalTeam)===normClub(club)&&c.roleGroup===position) ?? null;
}
export function shortDate(value: string | null, long = false): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('ru-RU',long ? {day:'numeric',month:'long',timeZone:'Europe/Moscow'} : {day:'2-digit',month:'2-digit',timeZone:'Europe/Moscow'}).format(date);
}
const finite = (n: number | null | undefined): number | null => typeof n==='number' && Number.isFinite(n) ? n : null;

// ART-7.5 approved mock records; only consumed for explicitly isolated demo.
// They never enter server calculations or the actual accrual ledger.
type DemoRow = [date:string,club:string,score:string,rating:number,minutes:number,goals:number,assists:number,shots:number,status:'confirmed'|'pending',multiplier:number|null,base:number|null,points:number|null,note:string];
const DEMO_ROWS: Record<string,DemoRow[]> = {
  haaland:[
    ['02.11','Борнмут','3:1',7.1,83,1,1,3,'confirmed',1.5,50,75,'Гол и голевая передача.'],
    ['09.11','Ливерпуль','1:1',6.4,90,0,0,1,'confirmed',1,50,50,'Один удар в створ, без голов.'],
    ['22.11','Ньюкасл','2:0',7.0,86,1,0,1,'confirmed',1,50,50,'Гол после передачи с фланга.'],
    ['29.11','Лидс','2:1',7.6,90,1,0,2,'confirmed',1.5,50,75,'Гол и два удара в створ.'],
    ['18.12','Арсенал','3:1',8.0,90,2,0,3,'confirmed',2,50,100,'Два гола и оценка 8,0.'],
  ],
  mbappe:[
    ['02.11','Валенсия','2:0',6.9,84,1,0,2,'confirmed',1.5,50,75,'Гол и два удара в створ.'],
    ['09.11','Райо Вальекано','1:1',7.4,89,1,0,2,'confirmed',1.5,50,75,'Гол после смещения на фланг.'],
    ['22.11','Эльче','2:1',8.0,90,2,0,3,'confirmed',2,50,100,'Два гола и три удара в створ.'],
    ['29.11','Жирона','1:1',6.7,74,0,0,1,'confirmed',1,50,50,'Один удар в створ.'],
    ['10.12','Барселона','2:2',7.8,90,1,0,2,'pending',null,null,null,'Статистика предварительная. Начисление не подтверждено.'],
  ],
  saka:[
    ['02.11','Бернли','1:0',7.2,90,0,0,2,'confirmed',1,50,50,'Два удара в створ.'],
    ['09.11','Сандерленд','2:0',7.7,88,1,0,2,'confirmed',1.5,50,75,'Гол и два удара в створ.'],
    ['22.11','Тоттенхэм','2:1',7.0,80,0,1,1,'confirmed',1,50,50,'Голевая передача после прострела.'],
    ['29.11','Челси','1:1',6.8,86,0,0,1,'confirmed',1,50,50,'Один удар в створ.'],
    ['18.12','Манчестер Сити','1:3',7.4,90,0,1,1,'confirmed',1,50,50,'Голевая передача.'],
  ],
  yamal:[
    ['02.11','Эльче','2:0',7.8,90,1,1,3,'confirmed',1.5,50,75,'Гол и передача после смещения в центр.'],
    ['09.11','Сельта','1:1',7.4,89,0,1,2,'confirmed',1,50,50,'Голевая передача с правого фланга.'],
    ['22.11','Атлетик','3:1',8.2,90,2,0,4,'confirmed',2,50,100,'Два гола и четыре удара в створ.'],
    ['29.11','Алавес','2:0',7.4,89,1,0,2,'confirmed',1.5,50,75,'Гол после передачи из глубины.'],
    ['06.12','Бетис','2:1',7.1,82,0,1,2,'confirmed',1,50,50,'Голевая передача и два удара в створ.'],
  ],
  vinicius:[], bellingham:[],
};
const DEMO_CALENDAR: Record<string,ArtPlayer['next']> = {
  haaland:{club:'Кристал Пэлас',date:'21 декабря',place:'В гостях',status:'Состав не объявлен'},
  mbappe:{club:'Алавес',date:'14 декабря',place:'В гостях',status:'Ожидает подтверждения'},
  saka:{club:'Барселона',date:'21 декабря',place:'Дома',status:'Состав не объявлен'},
  yamal:{club:'Арсенал',date:'21 декабря',place:'В гостях',status:'Состав не объявлен'},
  vinicius:{club:'Алавес',date:'14 декабря',place:'В гостях',status:'Ожидает подтверждения'},
  bellingham:{club:'Алавес',date:'14 декабря',place:'В гостях',status:'Ожидает подтверждения'},
};
export function demoPlayers(): ArtPlayer[] {
  return REFERENCE.filter(c=>c.id!== 'pedri').map(c=>{
    const rows = DEMO_ROWS[c.id] ?? [];
    const matches:ArtMatch[] = rows.map(([date,club,score,rating,minutes,goals,assists,shots,status,multiplier,base,points,note]) => ({
      id:`${c.id}:${date}`, date,club,score,rating,minutes,goals,assists,shots,status:status==='confirmed'?'confirmed':'preliminary',multiplier,base,points,note,
      protocolId: (c.id==='haaland'||c.id==='saka')&&date==='18.12'?'city-arsenal':c.id==='mbappe'&&date==='10.12'?'madrid-barcelona':undefined,
    }));
    return {id:c.id,name:c.name,club:c.club,position:c.role,card:c,ownedCard:null,matches,average:rows.length ? rows.reduce((a,r)=>a+r[3],0)/rows.length:null,next:DEMO_CALENDAR[c.id]??null};
  });
}
function formToPlayer(f: PlayerFormSummary, cards:OwnedCardView[]): ArtPlayer {
  const owned = cards.find(c=>f.instanceIds?.includes(c.instanceId)) ?? ownedFor(f.playerName,f.teamName,f.position,cards);
  // Actual owned card wins over static reference rendering in the game.
  const ref = referenceCard(f.playerName,f.teamName);
  return {id:f.playerKey,name:f.playerName,club:f.teamName??'Клуб не указан',position:pos(f.position),ownedCard:owned,card:ref,
    average:finite(f.averageRating),next:null,matches:[...f.lastMatches].slice(0,5).reverse().map(m=>({
      id:m.matchKey,date:shortDate(m.playedAt),club:m.opponent??m.matchLabel,score:null,rating:finite(m.rating),minutes:finite(m.minutesPlayed),
      goals:finite(m.goals),assists:finite(m.assists),shots:finite(m.shots),status:m.status,
      multiplier:m.status==='confirmed'&&!m.provisional?finite(m.performanceMultiplier):null,
      base:null,points:null,note:m.note??f.dataNotice,
      // Fixture matchKey is not guaranteed to be an application match ID.
    })),
  };
}
export function mergeLiveForms(fixture:FootballIntelligencePayload,cards:OwnedCardView[],live:LiveImpactView[]):FootballIntelligencePayload {
  if(!live.length)return fixture;
  const forms=new Map(fixture.forms.map(f=>[f.playerKey,f]));
  const grouped=Object.groupBy(live,row=>'p:'+row.playerId);
  for(const [key,rows] of Object.entries(grouped)){
    const card=cards.find(c=>rows?.some(r=>r.cardId===c.instanceId));
    if(!card||!rows)continue;
    const prev=forms.get(key);
    const entries=new Map(prev?.lastMatches.map(m=>[m.matchKey,m]));
    for(const row of rows){
      const old=entries.get(row.id);
      if(old?.status==='confirmed'||(!row.updatedAt && old))continue;
      entries.set(row.id,{matchKey:row.id,matchLabel:row.fixture,opponent:null,playedAt:row.kickoff,status:'preliminary',
        minutesPlayed:row.minutes,rating:row.rating,goals:row.goals,assists:row.assists,shots:row.shots,
        position:card.roleGroup,performanceLevel:null,performanceMultiplier:null,provisional:true,note:liveImpactLabel(row)});
    }
    const lastMatches=[...entries.values()].sort((a,b)=>(b.playedAt??'').localeCompare(a.playedAt??'')).slice(0,5);
    const ratings=lastMatches.flatMap(m=>m.rating===null?[]:[m.rating]);
    const avg=ratings.length?ratings.reduce((sum,n)=>sum+n,0)/ratings.length:null;
    forms.set(key,{...prev,playerKey:key,playerName:prev?.playerName??card.playerName,teamName:prev?.teamName??card.clubName??card.nationalTeam??null,
      position:prev?.position??card.roleGroup,rarity:prev?.rarity??card.rarity,lastMatches,
      instanceIds:[...new Set([...(prev?.instanceIds??[]),...rows.map(r=>r.cardId)])],averageRating:avg,
      ratingMatchesCount:ratings.length,trend:prev?.trend??'unknown',trendLabel:prev?.trendLabel??'',
      multipliersHistory:prev?.multipliersHistory??[],positionIndicators:prev?.positionIndicators??[],
      dataNotice:prev?.dataNotice??'Предварительная статистика матча.',dataStatus:prev?.dataStatus??'no_confirmed_data'});
  }
  return {...fixture,forms:[...forms.values()]};
}

export function formPlayers(fixture:FootballIntelligencePayload, cards:OwnedCardView[], demo:boolean):ArtPlayer[] {
  return demo?demoPlayers():fixture.forms.map(f=>formToPlayer(f,cards));
}
export function scoutingPlayers(fixture:FootballIntelligencePayload, report:RealScoutingReport|null|undefined, cards:OwnedCardView[], demo:boolean):ArtPlayer[] {
  if(demo) return demoPlayers();
  if(!report) return [];
  const seen=new Set<string>();
  const result:ArtPlayer[]=[];
  for(const rec of [...report.bySlot.GK,...report.bySlot.OF1,...report.bySlot.OF2]){
    if(seen.has(rec.playerKey))continue;
    seen.add(rec.playerKey);
    const form=fixture.forms.find(f=>f.playerKey===rec.playerKey) ?? fixture.forms.find(f=>!f.instanceIds&&matchesName(f.playerName,rec.playerName)&&normClub(f.teamName)===normClub(rec.teamName)&&f.position===rec.position);
    const owned=cards.find(c=>c.instanceId===rec.cardInstanceId)??null;
    const player:ArtPlayer=form?formToPlayer(form,cards):{id:rec.cardInstanceId,name:rec.playerName,club:rec.teamName??'Клуб не указан',position:pos(rec.position),card:referenceCard(rec.playerName,rec.teamName),ownedCard:owned,matches:[],average:null,next:null};
    result.push({...player,id:rec.cardInstanceId,ownedCard:owned??player.ownedCard,next:rec.nextMatchLabel?{club:rec.nextMatchLabel,date:shortDate(rec.nextMatchKickoffUtc,true),place:`Доступно матчей: ${rec.availableMatchCount}`,status:rec.lockedForNextMatch?'Состав заблокирован':'Подходящий матч'}:null});
  }
  return result;
}
function demoLedger():LedgerItem[] {
  const mock: Array<[string,string,string,string,number|null,number|null,string]> = [
    ['haaland','city-arsenal','MCI · ARS','18 декабря',2,100,'Два гола и оценка 8,0. Множитель указан в подтверждённом отчёте.'],
    ['saka','city-arsenal','MCI · ARS','18 декабря',1,50,'Голевая передача. Начисление за выступление указано в подтверждённом отчёте.'],
    ['mbappe','madrid-barcelona','RMA · BAR','10 декабря',null,null,'Статистика доступна предварительно. Множитель и очки появятся после подтверждения отчёта.'],
    ['pedri','madrid-barcelona','RMA · BAR','10 декабря',null,null,'Голевой эпизод отображается предварительно. Начислений пока нет.'],
  ];
  return mock.map(([id,protocol,match,date,multiplier,points,reason])=>({id:`${protocol}:${id}`,playerId:id,playerName:REFERENCE.find(c=>c.id===id)!.name,photo:portrait(id),match,date,status:points===null?'review':'confirmed',multiplier,points,reason,protocolId:protocol,source:'demo'}));
}
export function ledgerItems(reports:CardBonusReportView[], demo:boolean):LedgerItem[] {
  if(demo) return demoLedger();
  return reports.flatMap(report=>report.items.map(item=>({
    id:`${item.reportId}:${item.lineupSlotId}`,playerId:item.playerKey??`${item.cardName}|${item.cardTeamName??''}`,playerName:item.cardName,photo:item.cardPhotoUrl,
    match:`${item.homeTeamName} · ${item.awayTeamName}`,date:shortDate(item.kickoffAt,true),
    status:item.awarded?'confirmed' as const:'noaward' as const,multiplier:item.performanceMultiplier ?? null,points:item.awarded?finite(item.points):null,
    reason:!item.awarded?'По результатам проверки очки не начислены.':item.performanceMultiplier != null ? `База: ${item.basePoints??'—'} очков. Выступление ×${item.performanceMultiplier}. Компенсация ×${item.compensationMultiplier ?? '—'}. Итог включает компенсацию.` : 'Начисление по прежним правилам. Множитель не указан.',
    protocolId:item.matchId||null,source:item.source,
  })));
}
