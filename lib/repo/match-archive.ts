import { db } from '@/lib/db';
import { toMatchView,type MatchRow } from './mappers';

// Только матчи календаря сезона. Архив не загружает отдельные составы на каждый матч.
export async function seasonMatchArchive(seasonId:string, profileId:string|null,matchId?:string){
  const sql=db();
  const rows=await sql<MatchRow[]>`
    select m.id,m.league_code,m.league_title,m.home_name,m.home_logo,m.away_name,m.away_logo,
      m.kickoff_utc,m.status,m.minute,m.home_score,m.away_score,m.ht_home_score,m.ht_away_score,
      m.corners_home,m.corners_away,m.yellow_cards_home,m.yellow_cards_away,m.red_cards_home,m.red_cards_away,
      m.possession_home,m.possession_away,m.shots_on_target_home,m.shots_on_target_away,true as in_scope,
      count(distinct q.id)::int as question_count,count(distinct a.question_id)::int as my_answered
    from matchdays d join matchday_matches mm on d.id=mm.matchday_id and mm.in_scope
    join matches m on m.id=mm.match_id
    left join questions q on q.matchday_id=d.id and q.match_id=m.id and not q.is_bonus
    left join answers a on a.question_id=q.id and a.profile_id=${profileId}
    where d.season_id=${seasonId} and (d.opens_at<=now() or m.status='FT')
      ${matchId?sql`and m.id::text=${matchId}`:sql``}
    group by m.id order by m.kickoff_utc desc,m.id`;
  return rows.map(toMatchView);
}
