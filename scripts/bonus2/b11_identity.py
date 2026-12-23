"""B11. Audit + rollback rehearsal in the approved isolated database only."""
import csv
import json
import os
import subprocess
from pathlib import Path

docs=Path(__file__).resolve().parents[2]/'docs/bonus-2.0'
batch=json.loads((docs/'B9_6_CANDIDATES.json').read_bytes())
with (docs/'B9_4_1_REGISTRY.csv').open(encoding='utf-8-sig') as f:
    registry={r['internalKey']:r for r in csv.DictReader(f)}
keys={k for k,v in registry.items() if v['identity']=='confirmed' and v['localDb']=='registry_only'}
if len(keys)!=66 or len(batch)!=132 or {(x['internal_player_key'],x['provider']) for x in batch}!={(k,p) for k in keys for p in ('sstats_ls','sstats_sa')}:
    raise ValueError('Batch mismatch')
for x in batch:
    r=registry[x['internal_player_key']]
    p=x['provider'][-2:]
    if (x['canonical_player_key'],x['role_group'],x['provider_player_id'],x['provider_team_id'] or '',x['provider_birth_date'],x['status']) != (
            r['canonicalKey'],r['position'],r[p+'Id'],r[p+'Team'],r[p+'DOB'],'candidate'):
        raise ValueError(r['internalKey'])
    x.update(status='confirmed',source_snapshot='B11_LOCAL_66',match_method='import_reviewed')
    x['evidence'].update(ownerApproved=True,scope='B11_local_only')
cols=','.join(batch[0])
if not all(k.isidentifier() for k in batch[0]):
    raise ValueError('Invalid column')
payload=json.dumps(batch,ensure_ascii=False).replace("'","''")
sql=f"""
begin;
set local standard_conforming_strings=on;
set local search_path=public,pg_catalog;
lock table player_provider_identities in exclusive mode;
do $$ begin
 if current_database()<>'footballrace_identity_b941' or inet_server_addr() is distinct from '127.0.0.1'::inet
   or inet_server_port()<>55491 or (select count(*) from player_provider_identities)<>1162
   or (select count(*) from b941_audit)<>292 then raise exception 'Unexpected baseline'; end if;
end $$;
create temporary table old_ids as table player_provider_identities;
create temporary table old_grants as table achievement_grants;
create temporary table old_points as table score_events;
create temporary table src as select * from jsonb_populate_recordset(null::player_provider_identities,'{payload}'::jsonb);
-- Identity confidence only. Never transfer the club to a national card.
with canonical as (
 select internal_player_key,provider,provider_player_id,provider_birth_date,match_confidence from old_ids
 where status in ('confirmed','auto_confirmed')
 union all
 select internal_player_key,provider,provider_player_id,provider_birth_date,match_confidence from src
 where match_confidence is not null
)
update src s set match_confidence=c.match_confidence,
 evidence=s.evidence || jsonb_build_object('identityConfidenceSource',c.internal_player_key,'originalScoreMissing',true)
from canonical c where s.match_confidence is null and s.provider='sstats_ls' and s.provider_team_id is null
 and s.canonical_player_key=c.internal_player_key and s.provider=c.provider
 and s.provider_player_id=c.provider_player_id and s.provider_birth_date=c.provider_birth_date;
create table b11_audit(identity_id uuid primary key, before_row jsonb, after_row jsonb not null, imported_at timestamptz default now());
with added as (
 insert into player_provider_identities({cols},reviewed_at) select {cols},now() from src returning *
) insert into b11_audit(identity_id,after_row) select id,to_jsonb(added) from added;
do $$ begin
 if (select count(*) from b11_audit)<>132 or
 exists(select 1 from player_provider_identities group by provider,provider_player_id having count(distinct canonical_player_key)>1) or
 exists(select 1 from player_provider_identities group by canonical_player_key,provider having count(distinct provider_player_id)>1) or
 exists(select 1 from player_provider_identities group by canonical_player_key having count(distinct provider_birth_date)<>1) or
 exists(select 1 from player_provider_identities group by internal_player_key having count(*)<>2) or
 exists(table old_ids except all table player_provider_identities) then raise exception 'Conflict'; end if;
end $$;
savepoint undo_check;
delete from player_provider_identities p using b11_audit a where p.id=a.identity_id and to_jsonb(p)=a.after_row and a.before_row is null;
do $$ begin
 if exists(table old_ids except all table player_provider_identities) or exists(table player_provider_identities except all table old_ids)
 then raise exception 'Rollback mismatch'; end if;
end $$;
rollback to undo_check;
do $$ begin
 if exists(table old_grants except all table achievement_grants) or exists(table achievement_grants except all table old_grants)
 or exists(table old_points except all table score_events) or exists(table score_events except all table old_points)
 or (select count(*) from player_provider_identities)<>1294 then raise exception 'History mismatch'; end if;
end $$;
commit;
copy (select * from b11_audit order by after_row->>'internal_player_key',after_row->>'provider') to stdout csv header;
"""
result=subprocess.run(['E:/Program Files/PostgreSQL/18/bin/psql.exe','-Xqtw','-v','ON_ERROR_STOP=1',
    '-h','127.0.0.1','-p','55491','-U','postgres','-d','footballrace_identity_b941'],
    input=sql.encode(),stdout=subprocess.PIPE,check=True,env={**os.environ,'PGCLIENTENCODING':'UTF8'})
(docs/'B11_IMPORT.csv').write_bytes(result.stdout)
