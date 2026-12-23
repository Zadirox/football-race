"""Offline release gates. Run with --write to rebuild the reviewed server manifest."""
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

root=Path(__file__).resolve().parents[2]
docs=root/'docs/bonus-2.0'
def read(name):
    with (docs/name).open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))

registry=read('B9_4_1_REGISTRY.csv')
approved={}
ids={}
assert len(registry)==len({r['internalKey'] for r in registry})==690
assert [(r['internalKey'],r['position']) for r in registry]==[(r['internalKey'],r['position']) for r in read('B9_4_AUDIT.csv')]
assert {r['player'] for r in registry if r['identity']=='hold'}=={'Assane Diao','Omari Hutchinson','Xavi Espart'}
for r in registry:
    if r['identity']!='confirmed':
        continue
    assert r['canonicalKey'] and r['saDOB'] and r['saDOB']==r['lsDOB']
    for p in ['sa','ls']:
        pid=r[p+'Id']
        assert pid and ids.setdefault((p,pid),r['canonicalKey'])==r['canonicalKey']
    if r['localDb'] in ('confirmed','auto_confirmed'):
        assert r['saTeam']
        approved[r['internalKey']]=[r[k] for k in ('canonicalKey','saId','lsId','saTeam','lsTeam','saDOB')]
assert len(approved)==580 and all(v[0] in approved for v in approved.values())
batch=json.loads((docs/'B9_6_CANDIDATES.json').read_bytes())
pending={r['internalKey']:r for r in registry if r['localDb']=='registry_only' and r['identity']=='confirmed'}
assert len(pending)==66 and len(batch)==132
assert {(b['internal_player_key'],b['provider']) for b in batch}=={(k,p) for k in pending for p in ('sstats_ls','sstats_sa')}
for b in batch:
    k=b['internal_player_key']
    r=pending[k]
    p=b['provider'][-2:]
    assert b['status']=='candidate' and b['evidence']['ownerApproved'] is False and k not in approved
    assert b['canonical_player_key']==r['canonicalKey'] and b['role_group']==r['position']
    assert (b['provider_player_id'],b['provider_team_id'] or '',b['provider_birth_date'])==(r[p+'Id'],r[p+'Team'],r[p+'DOB'])
# B11 local approval: expand only from the committed audit, not from a candidate flag.
with (docs/'B11_IMPORT.csv').open(encoding='utf-8-sig') as f:
    added=[json.loads(a['after_row']) for a in csv.DictReader(f)]
assert len(added)==132
for k,r in pending.items():
    for p in ('sa','ls'):
        entry,=[x for x in added if x['internal_player_key']==k and x['provider']=='sstats_'+p]
        assert entry['status']=='confirmed' and entry['evidence']['ownerApproved'] is True
        assert entry['canonical_player_key']==r['canonicalKey'] and entry['role_group']==r['position']
        assert [entry['provider_player_id'],entry['provider_team_id'] or '',entry['provider_birth_date']]==[r[p+'Id'],r[p+'Team'],r[p+'DOB']]
    approved[k]=[r[key] for key in ('canonicalKey','saId','lsId','saTeam','lsTeam','saDOB')]
assert len(approved)==646 and len({v[0] for v in approved.values()})==561
manifest=root/'lib/bonus2/apply/approved-identities.json'
text='{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(v) for k,v in sorted(approved.items()))+'\n}\n'
if '--write' in sys.argv:
    manifest.write_bytes(text.encode())
assert manifest.read_text()==text
print('690 / 646 / 561 / 3 hold OK')
if '--identity-only' in sys.argv: sys.exit(0)
cache=root/'data/bonus2/cache'
games={}
for f in cache.glob('*Games_list*'):
    for g in json.loads(f.read_bytes())['data']['data']:
        if g.get('flashId'):
            games[g['flashId']]=(f.name.split('LeagueId=')[1].split('_')[0],g)
counts=Counter()
fields=Counter()
players=Counter()
observed=defaultdict(set)
for f in cache.glob('*GameLineups*'):
    flash=f.stem.split('id=')[-1]
    league,g=games[flash]
    counts[league]+=1
    assert g['statusName']=='Finished'
    data=json.loads(f.read_bytes())['data']
    assert data['status']=='OK'
    for side in data['data']['lineups']:
        expected=g['homeTeam' if side['side']==1 else 'awayTeam']['flashId']
        assert side['gameId']==flash
        if not expected:
            print('missing team ID',flash,side['side'])
        else:
            assert side['teamId']==expected
        for player in side['players']:
            stats=player.get('statistics') or {}
            if not stats.get('minutesPlayed'): continue
            players[league]+=1
            observed[player['playerId']].add(flash)
            fields.update(k for k,v in stats.items() if isinstance(v,(float,int)) and not isinstance(v,bool))
metrics='minutesPlayed rating goals assists saves goalsConceded penaltiesSaved tacklesWon interceptions clearances keyPasses dribblesWon shotsOnTarget passesTotal passesAccurate'.split()
print(counts,players,sum(players.values()),sum(len(v)>1 for v in observed.values()))
print({k:fields[k] for k in metrics})
