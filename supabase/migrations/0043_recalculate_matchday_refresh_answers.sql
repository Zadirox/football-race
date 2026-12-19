-- Regrade already-resolved automatic questions against the current final match
-- during the explicit administrative recalculation only. Ordinary resolve and
-- legacy/void dispositions retain the original behavior.
create or replace function public.rpc_recalculate_matchday(
  p_matchday uuid,
  p_actor uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_md matchdays;
  v_spent integer;
  v_actor_role user_role;
begin
  select role into v_actor_role from profiles where id = p_actor;
  if v_actor_role is distinct from 'admin' then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;

  select * into v_md from matchdays where id = p_matchday for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'MATCHDAY_NOT_FOUND');
  end if;

  select count(*) into v_spent
    from rolls r
    join dice d on d.id = r.dice_id
   where d.matchday_id = p_matchday;

  if v_spent > 0 then
    return jsonb_build_object('ok', false, 'code', 'RECALC_BLOCKED_DICE_SPENT');
  end if;

  insert into audit_log (actor_id, action, entity, entity_id, before, after)
  values (p_actor, 'recalculate_matchday', 'matchdays', p_matchday::text,
          jsonb_build_object('resolved_at', v_md.resolved_at),
          jsonb_build_object('reason', p_reason));

  delete from score_events
   where season_id = v_md.season_id
     and ref_table = 'questions'
     and ref_id in (select id from questions where matchday_id = p_matchday);

  delete from dice where matchday_id = p_matchday;

  update answers a
     set is_correct = null
    from questions q
   where a.question_id = q.id and q.matchday_id = p_matchday;

  -- The ordinary resolver only computes keys for open/locked questions. It
  -- would otherwise use the old key here and silently restore the old ledger.
  -- Keep manual keys, explicitly void questions, and the status transitions
  -- for cancelled/postponed matches under the original resolver policy.
  update questions q
     set correct_option = public.fn_question_answer(q.rule, m)
    from matches m
   where q.matchday_id = p_matchday
     and q.match_id = m.id
     and q.source = 'auto'
     and q.status = 'resolved'
     and m.status = 'FT';

  update matchdays
     set resolved_at = null, status = 'resolving', q_total = null
   where id = p_matchday;

  return public.rpc_resolve_matchday(p_matchday);
end;
$$;

revoke all on function public.rpc_recalculate_matchday(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.rpc_recalculate_matchday(uuid, uuid, text) to service_role;
