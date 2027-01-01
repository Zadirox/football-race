import type { SquadProtocolEntry, SquadCard } from '@/components/squad-expansion/types';
import { intervals } from '@/lib/bonus2/apply/stability';
import { getPerformanceRulesV3 } from '@/lib/bonus2/performance/config_v3';
import { evaluatePerformance } from '@/lib/bonus2/performance/evaluator';
import { BASE_POINTS, LEVEL_MULTIPLIER, type NormalizedPlayerMatchStats } from '@/lib/bonus2/performance/types';
import { type Db } from '@/lib/db';
import type { TransactionSql } from 'postgres';
import { MAIN, settle, type Outcome, type SquadDraft } from './engine';
import type { Participation } from './paid';

export type ProviderRef = { player: string; teamSa: string; teamLs: string | null };
export type FrozenCard = SquadCard & { provider: ProviderRef | null };
export type Protocol = {
  flash: string; home: string; away: string; home_sa: string; away_sa: string;
  played: NormalizedPlayerMatchStats[];
  absences: { player: string; team: string }[] | null;
};

export function squadParticipation(cards: FrozenCard[], evidence: Protocol) {
  const result = new Map<string, Participation>();
  if (!Array.isArray(evidence.played)) return result;
  for (const card of cards) {
    const ref=card.provider;
    const team=card.side==='home' ? evidence.home : evidence.away;
    const sa=card.side==='home' ? evidence.home_sa : evidence.away_sa;
    if(!ref || ref.teamSa!==sa || (ref.teamLs!==null && ref.teamLs!==team)) continue;
    const rows=evidence.played.filter(row=>row.providerPlayerId===ref.player);
    if(rows.length===1 && rows[0]?.providerMatchId===evidence.flash && rows[0].teamId===team
      && rows[0].played===true && (rows[0].minutesPlayed??0)>0) result.set(card.instanceId,'played');
    else if(rows.length===0 && evidence.absences?.some(row=>row.player===ref.player&&row.team===team))
      result.set(card.instanceId,'not_played');
  }
  return result;
}

export function describeSquadProtocol(draft: SquadDraft, cards: FrozenCard[], revision: number, version: string, evidence?: Protocol) {
  const byId = new Map(cards.map(card => [card.instanceId,card]));
  const pending = (): SquadProtocolEntry[] => MAIN.flatMap(slot => {
    const card = byId.get(draft.main[slot] ?? '');
    return card ? [{ slot,playerName:card.playerName,status:'pending',detail:'Ожидаем подтверждение участия и статистики' }] : [];
  });
  if (!evidence || !Array.isArray(evidence.played)) return pending();
  const outcomes = new Map<string,Outcome>();
  const rules = getPerformanceRulesV3();
  for (const card of cards) {
    const ref = card.provider;
    const team = card.side === 'home' ? evidence.home : evidence.away;
    const sa = card.side === 'home' ? evidence.home_sa : evidence.away_sa;
    if (!ref || ref.teamSa !== sa || (ref.teamLs !== null && ref.teamLs !== team)) continue;
    const rows = evidence.played.filter(row => row.providerPlayerId === ref.player);
    if (rows.length === 1) {
      const row = rows[0]!;
      if (row.providerMatchId !== evidence.flash || row.teamId !== team || row.played !== true
        || !row.minutesPlayed || row.minutesPlayed <= 0) continue;
      const evaluation = evaluatePerformance({stats:row,position:card.roleGroup,rarity:card.rarity,rules});
      if (evaluation.finalizableNow && evaluation.status === 'resolved' && evaluation.participated === true && evaluation.calculatedReward) {
        outcomes.set(card.instanceId,{status:'played',points:evaluation.calculatedReward.provenPoints});
      }
    } else if (rows.length === 0 && evidence.absences?.some(row => row.player === ref.player && row.team === team)) {
      outcomes.set(card.instanceId,{ status:'not_played' });
    }
  }

  // This preview needs only the official substitutions and the raw v3 evaluation.
  // A zero additional fund internal to the preview grants nothing and is never presented as a policy.
  const maxIndividual = Math.max(...Object.values(BASE_POINTS))*LEVEL_MULTIPLIER.x2;
  const result = settle({
    revision, ruleVersion:version, draft,
    cards:cards.map(c => ({ instanceId:c.instanceId,canonicalId:c.canonicalPlayerId,role:c.roleGroup,eligible:true,owned:true })),
  }, outcomes, { version,maxIndividual,cap:maxIndividual*3,extraBps:0 });
  if (result.status !== 'final') return pending();

  return result.rows.flatMap<SquadProtocolEntry>(row => {
    const main = byId.get(row.mainId ?? '');
    if (!main) return [];
    const effective = byId.get(row.effectiveId ?? '');
    if (!effective) return [{ slot:row.slot,playerName:main.playerName,status:'no_minutes',detail:'Подтверждено, что футболист не вышел' }];
    return [{
      slot:row.slot, playerName:effective.playerName,
      replacedPlayerName:row.reason === 'substituted' ? main.playerName : undefined,
      status:row.rawPoints ? 'evaluated' : 'no_points',
      detail:row.rawPoints ? `Оценка выступления: ${row.rawPoints} до коэффициентов состава` : 'Подтверждён нулевой вклад выступления',
    }];
  });
}

export async function confirmedSquadProtocol(sql: Db | TransactionSql, seasonId: string, matchId: string) {
  const {first,second} = intervals();
  const [protocol] = await sql<Protocol[]>`
    select b.game->>'flashId' as flash,b.game#>>'{homeTeam,flashId}' as home,b.game#>>'{awayTeam,flashId}' as away,
      b.game#>>'{homeTeam,id}' as home_sa,b.game#>>'{awayTeam,id}' as away_sa,q.protocol as played,a.confirmed as absences
    from public.matches m join public.bonus2_match_links b on b.match_id=m.id and b.revoked_at is null
    join public.bonus2_protocol_queue q on q.match_id=m.id
    left join public.match_squad_absences_v2 a on a.match_id=m.id and a.season_id=${seasonId}
    where m.id=${matchId} and m.status='FT' and b.provider=m.provider and b.external_id=m.external_id
      and b.kickoff=m.kickoff_utc and b.league_code=m.league_code and b.home_name=m.home_name and b.away_name=m.away_name
      and b.game->>'homeResult'=m.home_score::text and b.game->>'awayResult'=m.away_score::text
      and (m.provider<>'sstats' or nullif(m.raw->>'flashId','') is null or m.raw->>'flashId'=b.game->>'flashId')
      and b.game->>'flashId'<>'' and b.game#>>'{homeTeam,flashId}'<>b.game#>>'{awayTeam,flashId}'
      and b.game#>>'{homeTeam,id}'<>b.game#>>'{awayTeam,id}'
      and q.stage=3 and q.reason is null and q.first_at is not null and q.second_at is not null
      and q.first_at>=least(b.verified_at,b.kickoff+interval '210 minutes')+${first}*interval '1 minute'
      and q.second_at>=q.first_at+${second-first}*interval '1 minute'
  `;
  return protocol;
}
