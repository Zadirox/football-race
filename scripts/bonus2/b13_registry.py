"""Подготовить SQL офлайн. По умолчанию откат. Без доступа к БД и сети."""
import csv,json,sys
from b941_import import staged,root,docs

if not __debug__ or sys.argv[1:] not in ([],['--commit']):
    raise SystemExit('Ожидается запуск без -O и без аргументов либо --commit')
manifest=json.loads((root/'lib/bonus2/apply/approved-identities.json').read_text(encoding='utf8'))
cols=list(staged[0])
rows=[r for r in staged if r['internal_player_key'] in manifest]
with (docs/'B11_IMPORT.csv').open(encoding='utf-8-sig') as f:
    for entry in csv.DictReader(f):
        r=json.loads(entry['after_row'])
        rows.append({k:r[k] for k in cols})
assert len(rows)==len(set((r['internal_player_key'],r['provider']) for r in rows))==1292
assert len(manifest)==646
for r in rows:
    k=r['internal_player_key']
    v=manifest[k]
    i={'sstats_sa':1,'sstats_ls':2}[r['provider']]
    assert [r['canonical_player_key'],r['provider_player_id'],r['provider_team_id'] or '',r['provider_birth_date']]==[v[0],v[i],v[i+2],v[5]],k
    assert r['status'] in ('confirmed','auto_confirmed')
payload=json.dumps(rows,ensure_ascii=True)
assert '$b13$' not in payload
fields=','.join(cols)
print(f"""begin;
set local search_path=pg_temp,pg_catalog;
lock table public.player_provider_identities in exclusive mode;
create temp table incoming on commit drop as select {fields} from
 jsonb_populate_recordset(null::public.player_provider_identities,$b13${payload}$b13$);
do $$ begin
 if exists(select from incoming i join public.player_provider_identities p using(provider)
  where (p.internal_player_key=i.internal_player_key and
    (p.status not in ('confirmed','auto_confirmed') or
     (p.canonical_player_key,p.provider_player_id,p.provider_birth_date,p.provider_team_id)
       is distinct from (i.canonical_player_key,i.provider_player_id,i.provider_birth_date,i.provider_team_id)))
  or (p.provider_player_id=i.provider_player_id and p.status in ('confirmed','auto_confirmed')
      and p.canonical_player_key is distinct from i.canonical_player_key))
 then raise exception 'identity conflict'; end if;
end $$;
with added as (
 insert into public.player_provider_identities({fields}) select {fields} from incoming i
 where not exists(select from public.player_provider_identities p
   where p.internal_player_key=i.internal_player_key and p.provider=i.provider)
 returning id
)
select count(*) inserted,array_agg(id) audit_ids from added;
select count(*) matching_required_1292 from incoming i join public.player_provider_identities p
 using(internal_player_key,provider,provider_player_id);
{'commit' if sys.argv[1:] else 'rollback'};""")
