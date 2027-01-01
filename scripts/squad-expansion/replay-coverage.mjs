import { readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import postgres from 'postgres';

const [envPath, destination] = process.argv.slice(2);
if (!envPath || !destination) throw Error('Укажите локальный файл окружения и путь для обезличенного отчёта.');
const url = new URL(parseEnv(readFileSync(envPath,'utf8')).PROD_DATABASE_URL);
if (!url.hostname.endsWith('.pooler.supabase.com') || url.pathname !== '/postgres') throw Error('Неверный адрес для read-only проверки.');
const db = postgres(url.href, {ssl:'require',max:1,prepare:false,connect_timeout:8});
try {
  const report = await db.begin('isolation level repeatable read read only', async tx => {
    await tx`set local statement_timeout='15000ms'`;
    const [counts] = await tx`
      with cohorts as (
        select l.profile_id,l.season_id,l.match_id,count(*)::int as submitted,
          count(r.lineup_slot_id)::int as legacy_results,
          count(e.lineup_slot_id)::int as bonus2_final
        from public.lineup_slots l
        join public.matches m on m.id=l.match_id and m.status='FT'
        left join public.lineup_card_results r on r.lineup_slot_id=l.id
        left join lateral (select lineup_slot_id from public.player_performance_evaluations e
          where e.lineup_slot_id=l.id and e.finalized_at is not null and e.engine_mode='enabled' limit 1) e on true
        group by l.profile_id,l.season_id,l.match_id
      )
      select count(*)::int as submitted_profile_matches,count(distinct match_id)::int as matches,
        count(distinct profile_id)::int as profiles,
        count(*) filter(where submitted=legacy_results)::int as legacy_complete,
        count(*) filter(where submitted=bonus2_final)::int as bonus2_complete
      from cohorts
    `;
    const [sources] = await tx`
      select (select count(*)::int from public.card_instances) as current_inventory_rows,
        (select count(*)::int from public.player_match_stat_snapshots where is_latest) as current_stat_rows,
        (select count(*)::int from public.bonus2_observations where phase='second') as second_observations,
        (select array_agg(table_name order by table_name) from information_schema.tables
          where table_schema='public' and table_name ~ '(ownership|inventory|membership|snapshot|history)') as candidate_history_tables,
        (select array_agg(column_name order by ordinal_position) from information_schema.columns
          where table_schema='public' and table_name='card_instances') as inventory_columns,
        (select array_agg(column_name order by ordinal_position) from information_schema.columns
          where table_schema='public' and table_name='cards') as template_columns
    `;
    const [history] = await tx`
      select
        (select array_agg(column_name order by ordinal_position) from information_schema.columns
          where table_schema='public' and table_name='player_club_memberships') as club_membership_columns,
        (select array_agg(column_name order by ordinal_position) from information_schema.columns
          where table_schema='public' and table_name='season_snapshot_cache') as season_cache_columns,
        (select count(*)::int from public.bonus2_protocol_queue where stage=3) as complete_match_protocols
    `;
    const baseline = await tx`
      with per_match as (
        select l.profile_id,l.season_id,l.match_id,count(*) as slots,
          count(e.lineup_slot_id) as evaluated,sum(e.proven_points)::int as raw_points
        from public.lineup_slots l join public.matches m on m.id=l.match_id and m.status='FT'
        left join lateral (select e.lineup_slot_id,e.proven_points from public.player_performance_evaluations e
          where e.lineup_slot_id=l.id and e.finalized_at is not null and e.engine_mode='enabled'
          order by e.finalized_at desc,e.id desc limit 1) e on true
        group by l.profile_id,l.season_id,l.match_id
      ), complete as (
        select dense_rank() over(order by profile_id)::int as profile_key,raw_points
        from per_match where slots=evaluated
      )
      select coalesce('Профиль '||profile_key::text,'Все') as profile, count(*)::int as matches,
        round(avg(raw_points),2)::float as mean,percentile_disc(.1) within group(order by raw_points) as p10,
        percentile_disc(.5) within group(order by raw_points) as p50,percentile_disc(.9) within group(order by raw_points) as p90,
        percentile_disc(.99) within group(order by raw_points) as p99,sum(raw_points)::int as total
      from complete group by grouping sets ((),(profile_key)) order by profile_key nulls first
    `;
    return { extractedAt:new Date().toISOString(), counts,sources,history,baseline,
      comparable:0, exclusion:'Не найден полный проверяемый снимок владения, каталога и выбора на дедлайн' };
  });
  writeFileSync(destination, JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
} catch (error) {
  console.error(JSON.stringify({code:error.code??error.name}));
  process.exitCode=1;
} finally { await db.end(); }
