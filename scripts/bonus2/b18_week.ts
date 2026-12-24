// Только оператор с серверным доступом. Без явного подтверждения выполняется просмотр.
import { db,closeDb } from '../../lib/db';
import { computeTeamOfWeekFromRows } from '../../lib/bonus2/team-of-week';
import { loadSeasonPerformances } from '../../lib/repo/bonus2-analytics';

async function main(){
 const [season,date,action,version,admin,evidence]=process.argv.slice(2);
 if(!season || !date || !/^\d{4}-\d\d-\d\d$/.test(date))throw Error('Нужны сезон и понедельник недели');
 const sql=db();
 const [review]=await sql`select version,covered,games,slots,
   now()>=((week_start+7)+time '09:00') at time zone 'Europe/Moscow' as due
   from bonus2_week_review where season_id=${season} and week_start=${date}`;
 if(!review)throw Error('Неделя отсутствует');
 const {seasonRows,weekMatches}=await loadSeasonPerformances(season);
 // Предпросмотр доступен только оператору, не меняет статус публикации в приложении.
 const teamOfWeek=computeTeamOfWeekFromRows(seasonRows,weekMatches,new Date().toISOString(),
   {approvedWeeks:new Set(review.covered && review.due?[date]:[])});
 const week=teamOfWeek.weeks.find(w=>w.weekKey===date);
 const players=week?.slots.flatMap(s=>s.player?[s.player.canonicalPlayerId]:[])??[];
 if(!action){console.log(JSON.stringify({preview:true,review,week},null,2));return}
 if(action!=='--publish' || !version || !admin || !evidence?.trim() || !review.covered || !review.due ||
    review.version!==version || !week || week.formation!=='4-3-3' || players.length!==11 || new Set(players).size!==11)
   throw Error('Проверьте полноту, срок, версию и подтверждение администратора');
 const record=JSON.stringify({evidence,criteria:teamOfWeek.criteriaVersion,formation:week.formation,slots:week.slots});
 const saved=await sql`insert into bonus2_week_publications(season_id,week_start,approved_version,coverage_evidence,approved_by)
   select w.season_id,w.week_start,w.version,${record},p.id from bonus2_week_review w
   join profiles p on p.id=${admin} and p.role='admin'
   where w.season_id=${season} and w.week_start=${date} and w.covered and w.version=${version}
     and now()>=((w.week_start+7)+time '09:00') at time zone 'Europe/Moscow'
   on conflict(season_id,week_start) do update set approved_version=excluded.approved_version,
     coverage_evidence=excluded.coverage_evidence,approved_by=excluded.approved_by,approved_at=now()
     where bonus2_week_publications.approved_version<>excluded.approved_version
   returning week_start`;
 if(saved.length!==1)throw Error('Нет новой версии или нет допуска');
 console.log('Состав опубликован',date);
}
main().catch(e=>{console.error(e.code??'Не удалось подтвердить состав');process.exitCode=1}).finally(closeDb);
