-- Run only in footballrace_identity_b941. Preview by default.
\set ON_ERROR_STOP on
begin;
do $$
declare affected integer;
begin
  if current_database() <> 'footballrace_identity_b941' or inet_server_addr() <> '127.0.0.1'::inet
     or inet_server_addr() is null or inet_server_port() <> 55491 then
    raise exception 'Wrong local target';
  end if;
  delete from public.player_provider_identities i using public.b941_audit a
    where i.id=a.identity_id and a.before_row is null and to_jsonb(i)=a.after_row
      and i.source_snapshot='B9_4_DRY_RUN.csv' and i.match_method='import_reviewed';
  get diagnostics affected = row_count;
  if affected<>292 then raise exception 'Batch changed'; end if;
end $$;
select count(*) as remaining from public.player_provider_identities;
\if :{?apply_b941_rollback}
  \if :apply_b941_rollback
    commit;
  \else
    rollback;
  \endif
\else
  rollback;
\endif
