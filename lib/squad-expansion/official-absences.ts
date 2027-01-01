import type { TransactionSql } from 'postgres';
import { didNotEnter, type RawLineupPlayer } from '@/lib/bonus2/performance/normalize';

type Job = { id: string; flash: string; home: string; away: string; stage: number };
type Absence = { player: string; team: string };

export function officialAbsences(job: Job, payload: unknown): Absence[] {
  const response = payload as { status?: string; data?: {
    partial?: boolean; complete?: boolean; isPartial?: boolean; isComplete?: boolean;
    lineups?: { side: number; gameId: string; teamId: string; players: RawLineupPlayer[] }[];
  } } | null;
  const data = response?.data;
  if (response?.status !== 'OK' || !data || data.partial || data.isPartial
    || data.complete === false || data.isComplete === false || data.lineups?.length !== 2) return [];
  const sideFor = (team: string, index: number) => data.lineups?.find(s =>
    s.side === index && s.gameId === job.flash && s.teamId === team);
  const home = sideFor(job.home,1), away = sideFor(job.away,2);
  if (!home?.players?.length || !away?.players?.length || job.home === job.away) return [];
  const players = [home,away].flatMap(side => side.players.map(row => ({ row, team:side.teamId })));
  const ids = players.map(({row}) => String(row?.playerId ?? ''));
  if (ids.includes('') || new Set(ids).size !== ids.length) return [];
  return players.flatMap(({row,team}) => didNotEnter(row) ? [{ player:String(row.playerId),team }] : []);
}

export async function keepSquad52Absences(tx: TransactionSql, job: Job, payload: unknown, digest: string) {
  if (job.stage !== 1 && job.stage !== 2) return;
  const [schema] = await tx<{ installed: boolean }[]>`
    select to_regclass('public.match_squad_absences_v2') is not null as installed
  `;
  if (!schema?.installed) return;
  const [pinned] = await tx`select 1 from public.match_squad_mode_v2 where match_id=${job.id}`;
  if (!pinned) return;

  const observations = officialAbsences(job,payload);
  if (job.stage === 1) {
    await tx`insert into public.match_squad_absences_v2(season_id,match_id,first_digest,first_sample)
      select season_id,match_id,${digest},${tx.json(observations)} from public.match_squad_mode_v2 where match_id=${job.id}
      on conflict do nothing`;
  } else {
    await tx`update public.match_squad_absences_v2 set confirmed=(
      select coalesce(jsonb_agg(item),'[]'::jsonb) from jsonb_array_elements(first_sample) as item
      where ${tx.json(observations)}::jsonb @> jsonb_build_array(item))
      where match_id=${job.id} and first_digest=${digest} and confirmed is null`;
  }
}
