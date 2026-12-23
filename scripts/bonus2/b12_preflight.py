"""Emit read-only SQL to stdout. No DB credentials or network access."""
import csv,json,sys
from pathlib import Path
from collections import Counter

root=Path(__file__).resolve().parents[2]
def rows(name):
    with (root/'docs/bonus-2.0'/name).open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))

registry=rows('B9_4_1_REGISTRY.csv')
manifest=json.loads((root/'lib/bonus2/apply/approved-identities.json').read_text(encoding='utf8'))
assert len(registry)==len({r['internalKey'] for r in registry})==690
assert Counter(r['identity'] for r in registry)==dict(confirmed=646,hold=3,club_reference=17,unverified=24)
assert set(manifest)=={r['internalKey'] for r in registry if r['identity']=='confirmed'}
for i in (1,2):
    assert len({v[i] for v in manifest.values()})==len({v[0] for v in manifest.values()})==len({(v[0],v[i]) for v in manifest.values()})==561
batch=set()
for file,n in [('B9_4_1_IMPORT.csv',146),('B11_IMPORT.csv',66)]:
    seen=set()
    for audit in rows(file):
        r=json.loads(audit['after_row'])
        k=r['internal_player_key']
        i={'sstats_sa':1,'sstats_ls':2}[r['provider']]
        v=manifest[k]
        assert not audit['before_row'] and r['status']=='confirmed' and r['id']==audit['identity_id']
        assert [r['canonical_player_key'],r['provider_player_id'],r['provider_team_id'] or '',r['provider_birth_date']]==[v[0],v[i],v[i+2],v[5]]
        assert (k,i) not in seen and k not in batch
        seen.add((k,i))
    keys={k for k,i in seen}
    assert len(keys)==n and len(seen)==2*n
    batch.update(keys)
print('690 / 646 / 44, 212 pairs, 424 audit rows',file=sys.stderr)
data=json.dumps(manifest,ensure_ascii=True)
assert '$fr$' not in data
print("""begin isolation level repeatable read read only;
select rpm,daily_limit,cardinality(daily_starts) as reserved from public.sstats_budget;
select reason,count(*) from public.sstats_slot_checks where next_at is null group by reason;
with expected as (select key,value v from jsonb_each($fr$"""+data+"""$fr$::jsonb)),
ok as (
 select x.key from expected x
 join player_provider_identities a on a.internal_player_key=x.key and a.provider='sstats_sa'
 join player_provider_identities b on b.internal_player_key=x.key and b.provider='sstats_ls'
 where a.status in ('confirmed','auto_confirmed') and b.status in ('confirmed','auto_confirmed')
 and a.canonical_player_key=b.canonical_player_key and a.provider_birth_date=b.provider_birth_date
 and jsonb_build_array(a.canonical_player_key,a.provider_player_id,b.provider_player_id,
 a.provider_team_id,coalesce(b.provider_team_id,''),a.provider_birth_date::text)=x.v
 and not exists(select from player_provider_identities z where z.status in ('confirmed','auto_confirmed')
 and ((z.provider=a.provider and z.provider_player_id=a.provider_player_id)
 or (z.provider=b.provider and z.provider_player_id=b.provider_player_id))
 and z.canonical_player_key is distinct from a.canonical_player_key)
 group by x.key having count(*)=1)
select count(*) as matching_required_646 from ok;
with expected as (select key,value v from jsonb_each($fr$"""+data+"""$fr$::jsonb)), slots as (
select l.id slot,m.id match_id,m.provider,m.external_id,m.raw->>'flashId' flash,
 m.raw->>'statusName' state,m.raw->'season'->'league'->>'id' league,
 m.raw#>>'{homeTeam,id}' home_sa,m.raw#>>'{awayTeam,id}' away_sa,
 m.raw#>>'{homeTeam,flashId}' home_ls,m.raw#>>'{awayTeam,flashId}' away_ls,
 (select count(*) from matches z where z.provider='sstats' and z.raw->>'flashId'=m.raw->>'flashId') links,
 (select count(*) from catchup_daily_snapshots s where s.profile_id=l.profile_id
 and s.season_id=l.season_id and s.game_date=d.game_date and s.engine_mode='enabled') snapshots,
 m.external_id=m.raw->>'id' same_id,mm.in_scope,
 (case cs.kind when 'club' then 'club:'||cl.slug else 'nation:'||nt.slug end)||':'||c.player_slug card_key,
 m.kickoff_utc,m.league_code,m.home_name,m.away_name
 from lineup_slots l join matches m on l.match_id=m.id join matchdays d on d.id=l.matchday_id
 left join matchday_matches mm on mm.match_id=m.id and mm.matchday_id=d.id
 join card_instances ci on ci.id=l.card_instance_id join cards c on c.id=ci.card_id
 join card_sets cs on cs.id=c.set_id left join clubs cl on cl.id=c.club_id
 left join national_teams nt on nt.id=c.national_team_id
 where m.status='FT')
select slots.*,case when provider='sstats' and same_id and in_scope and links=1 and snapshots=1
 and lower(state)='finished' and league<>'' and home_sa<>away_sa and home_ls<>away_ls
 and home_ls<>'' and away_ls<>'' and flash<>'' and
 ((v->>3=home_sa and v->>4 in ('',home_ls)) or (v->>3=away_sa and v->>4 in ('',away_ls)))
 then 'CHECK_LINEUP_AND_FINALITY' else 'BLOCK' end as decision
 from slots left join expected on key=card_key order by kickoff_utc;
rollback;""")
