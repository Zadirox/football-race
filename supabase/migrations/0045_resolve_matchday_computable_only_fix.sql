-- 0045: поправка регресса rpc_resolve_matchday.
-- 0038 сохранила создание triumph_matchday_ingest_jobs, но потеряла исправление 0020
-- (original production): нельзя закрывать/начислять вопрос, если ответ ещё не вычислим.
-- Эта миграция объединяет оба эффекта:
--   - вопросы закрываются только когда fn_question_answer вернул не-null ответ;
--   - FT-матч с невычислимым ответом остаётся open/locked (без начисления очков/кубиков);
--   - сохраняется ingest-job (recovery при alreadyResolved + pending upsert в той же транзакции).

create or replace function public.rpc_resolve_matchday(p_matchday uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_md matchdays;
  v_q integer := 0;
  v_player record;
  v_answered integer;
  v_correct integer;
  v_bonus boolean;
  v_tier dice_tier;
  v_awarded integer := 0;
begin
  select * into v_md from matchdays where id = p_matchday for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'MATCHDAY_NOT_FOUND');
  end if;

  if v_md.resolved_at is not null then
    -- Recovery safety: ensure a job row exists for already-resolved matchdays (e.g. pre-0038 resolve missed ingest).
    -- Do not reset a done job.
    insert into public.triumph_matchday_ingest_jobs (
      matchday_id, season_id, game_date, resolved_at, status, attempts, created_at, updated_at
    ) values (
      v_md.id, v_md.season_id, v_md.game_date, v_md.resolved_at, 'pending', 0, now(), now()
    )
    on conflict (matchday_id) do nothing;
    return jsonb_build_object(
      'ok', true,
      'data', jsonb_build_object('alreadyResolved', true, 'qTotal', v_md.q_total)
    );
  end if;

  -- 1. Аннулируем вопросы перенесённых/отменённых матчей.
  update questions q
     set status = 'void', correct_option = null
    from matches m
   where q.match_id = m.id
     and q.matchday_id = p_matchday
     and m.status in ('PST','CANC','ABD')
     and q.status <> 'void';

  -- 2. Закрываем и считаем только реально вычислимые ответы.
  --    Если матч FT, но ответ null (answer = null), вопрос остаётся open/locked:
  --    не влияет на Q и не даёт быть ошибочно оценённым позже.
  with computed as (
    select q.id, public.fn_question_answer(q.rule, m) as answer
      from questions q
      join matches m on m.id = q.match_id
     where q.matchday_id = p_matchday
       and m.status = 'FT'
       and q.status in ('open', 'locked')
  ), resolved_q as (
    update questions q
       set correct_option = c.answer,
           status = 'resolved'
      from computed c
     where q.id = c.id
       and c.answer is not null
    returning q.id, q.correct_option
  )
  update answers a
     set is_correct = (a.choice = rq.correct_option)
    from resolved_q rq
   where a.question_id = rq.id;

  -- 3. Q — число засчитанных (обычных) вопросов.
  select count(*) into v_q
    from questions
   where matchday_id = p_matchday
     and status = 'resolved'
     and is_bonus = false;

  -- 4. Кубики: всем игрокам сезона, включая молчунов.
  for v_player in
    select profile_id
      from season_players
     where season_id = v_md.season_id
       and is_active
     order by profile_id
  loop
    select
      count(*) filter (where a.question_id is not null),
      count(*) filter (where a.is_correct is true)
      into v_answered, v_correct
      from questions q
      left join answers a
        on a.question_id = q.id
       and a.profile_id = v_player.profile_id
     where q.matchday_id = p_matchday
       and q.status = 'resolved'
       and q.is_bonus = false;

    select exists (
      select 1
        from answers a
        join questions q on q.id = a.question_id
       where a.profile_id = v_player.profile_id
         and q.matchday_id = p_matchday
         and q.is_bonus = true
         and a.is_correct is true
    ) into v_bonus;

    if v_q > 0 then
      v_tier := case
        when v_correct <= 0 then 'wood'::dice_tier
        when v_correct * 3 >= v_q * 2 then 'gold'::dice_tier
        when v_correct * 3 >= v_q then 'silver'::dice_tier
        else 'bronze'::dice_tier
      end;

      insert into dice (season_id, profile_id, tier, sides, source, matchday_id)
      values (
        v_md.season_id,
        v_player.profile_id,
        v_tier,
        case v_tier when 'gold' then 6 when 'silver' then 4 when 'bronze' then 3 else 2 end,
        'matchday',
        p_matchday
      )
      on conflict do nothing;

      v_awarded := v_awarded + 1;

      if v_bonus then
        insert into dice (season_id, profile_id, tier, sides, source, matchday_id)
        values (v_md.season_id, v_player.profile_id, 'gold', 6, 'exact_score', p_matchday)
        on conflict do nothing;
      end if;
    end if;
  end loop;

  -- 5. Очки.
  insert into score_events (season_id, profile_id, kind, points, ref_table, ref_id)
  select v_md.season_id, a.profile_id, 'prediction_hit', 10, 'questions', q.id
    from answers a
    join questions q on q.id = a.question_id
   where q.matchday_id = p_matchday
     and q.status = 'resolved'
     and q.is_bonus = false
     and a.is_correct is true
  on conflict do nothing;

  insert into score_events (season_id, profile_id, kind, points, ref_table, ref_id)
  select v_md.season_id, a.profile_id, 'exact_score', 40, 'questions', q.id
    from answers a
    join questions q on q.id = a.question_id
   where q.matchday_id = p_matchday
     and q.status = 'resolved'
     and q.is_bonus = true
     and a.is_correct is true
  on conflict do nothing;

  -- 6. Закрыть день.
  update matchdays
     set status = 'closed', resolved_at = now(), q_total = v_q
   where id = p_matchday;

  -- 7. Stage 04.3.3: durable ingest job in the SAME transaction as result fixation.
  -- Pending means triumph achievement ingest must be completed/retried by server maintenance.
  insert into public.triumph_matchday_ingest_jobs (
    matchday_id, season_id, game_date, resolved_at, status, attempts, last_error, last_attempt_at, processed_at, created_at, updated_at
  ) values (
    p_matchday, v_md.season_id, v_md.game_date, now(), 'pending', 0, null, null, null, now(), now()
  )
  on conflict (matchday_id) do update
    set season_id = excluded.season_id,
        game_date = excluded.game_date,
        resolved_at = excluded.resolved_at,
        status = 'pending',
        attempts = 0,
        last_error = null,
        last_attempt_at = null,
        processed_at = null,
        updated_at = now();

  insert into activity_log (season_id, kind, message, payload)
  values (
    v_md.season_id,
    'matchday_closed',
    format('Матчдэй день %s закрыт. Вопросов: %s', v_md.game_date, v_q),
    jsonb_build_object('matchday', p_matchday, 'qTotal', v_q)
  );

  return jsonb_build_object(
    'ok', true,
    'data', jsonb_build_object('qTotal', v_q, 'playersAwarded', v_awarded)
  );
end;
$$;

revoke all on function public.rpc_resolve_matchday(uuid) from public, anon, authenticated;
grant execute on function public.rpc_resolve_matchday(uuid) to service_role;
