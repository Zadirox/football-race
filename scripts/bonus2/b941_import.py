import csv
import json
import os
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[2]
docs = root / 'docs/bonus-2.0'
out = root.parent / 'audit_bonus_2_0/data/bonus2/out'


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))
base={x['internalKey']:x for x in read(out/'mapping_results.json')['results']}
teams = read(out/'team_resolutions.json')
page = (docs/'bonus2_manual_review_b8.html').read_text(encoding='utf8')
review = {i['internalKey']:i for i in json.JSONDecoder().raw_decode(page.split('const DATA = ',1)[1])[0]['items']}
prior=set()
staged=[]
for row in csv.DictReader((docs/'B9_4_AUDIT.csv').open(encoding='utf-8-sig')):
    if row['group'] not in ('База','Проба'):
        continue
    k=row['internalKey']
    if row['group']=='База':
        prior.add(k)
    r=base[k]
    team=teams[k.rsplit(':',1)[0]]
    a,b,canonical,alternatives=(row[j] for j in ('saId','lsId','canonicalProposal','alternatives'))
    for p in ('sa','ls'):
        x=r[p]['selected'] if k in prior else review[k][p]
        tid=row[p+'Team']
        is_member=bool(tid)
        if str(x['id'])!=row[p+'Id'] or r['roleGroup']!=row['position']:
            raise ValueError(k)
        staged.append(dict(internal_player_key=k,internal_kind=r['kind'],canonical_player_key=canonical,
            card_player_name=r['playerName'],card_team_key=r['teamKey'],card_team_name=r['teamName'],
            role_group=r['roleGroup'],provider='sstats_'+p,provider_player_id=str(x['id']),
            provider_player_name=x['name'],provider_birth_date=x['birthDate'],
            provider_team_id=tid if is_member else None,
            provider_team_name=team[p+'Team']['name'] if is_member else None,
            match_method='registry' if k in prior else 'import_reviewed',match_confidence=x['score'],
            status='auto_confirmed' if k in prior else 'confirmed',
            evidence={'pair':[a,b],'roster':is_member,'alternatives':alternatives,'identity':'confirmed','teamMembership':row['teamProof'],'positionSource':'card'},
            source_snapshot='mapping_results.json' if k in prior else 'B9_4_DRY_RUN.csv'))
if __name__ == '__main__':
    cols = ','.join(staged[0])
    payload = json.dumps(staged, ensure_ascii=False).replace("'", "''")
    sql = f"""
    begin;
    set local search_path=pg_temp,pg_catalog;
    set local standard_conforming_strings=on;
    lock table public.player_provider_identities in exclusive mode;
    do $$ begin
      if current_database()<>'footballrace_identity_b941' or exists(select from public.player_provider_identities)
      then raise exception 'Wrong or nonempty target'; end if;
    end $$;
    create table public.b941_audit(identity_id uuid primary key,before_row jsonb,after_row jsonb not null,imported_at timestamptz default now());
    create temp table src as select * from jsonb_populate_recordset(null::public.player_provider_identities,'{payload}'::jsonb);
    insert into public.player_provider_identities({cols}) select {cols} from src where status='auto_confirmed';
    with added as (
      insert into public.player_provider_identities({cols},reviewed_at)
      select {cols},now() from src where status='confirmed' returning *
    ) insert into public.b941_audit(identity_id,after_row) select id,to_jsonb(added) from added;
    do $$ begin
      if (select count(*) from public.b941_audit)<>292 or
         (select count(distinct after_row->>'internal_player_key') from public.b941_audit)<>146 or
         (select count(*) from public.player_provider_identities)<>1162
      then raise exception 'Unexpected batch'; end if;
    end $$;
    commit;
    copy (select * from public.b941_audit order by after_row->>'internal_player_key',after_row->>'provider') to stdout csv header;
    """
    result = subprocess.run(['E:/Program Files/PostgreSQL/18/bin/psql.exe','-X','-qAtw','-v','ON_ERROR_STOP=1',
        '-h','127.0.0.1','-p','55491','-U','postgres','-d','footballrace_identity_b941'],
        input=sql.encode(),capture_output=True,env={**os.environ,'PGCLIENTENCODING':'UTF8'})
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace')[:220])
    (docs/'B9_4_1_IMPORT.csv').write_bytes(result.stdout)
