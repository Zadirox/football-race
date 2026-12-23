"""Generate a candidate file only. No DB connection or approval action."""
import csv
import json
from pathlib import Path

root=Path(__file__).resolve().parents[2]
docs=root/'docs/bonus-2.0'
def read(name):
    with (docs/f'B9_4_1_{name}.csv').open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))

holds={r['internalKey'] for r in read('HOLD')}
page=(docs/'bonus2_manual_review_b8.html').read_text(encoding='utf8')
review={r['internalKey']:r for r in json.JSONDecoder().raw_decode(page.split('const DATA = ',1)[1])[0]['items']}
out=root.parent/'audit_bonus_2_0/data/bonus2/out'
base={r['internalKey']:r for r in json.loads((out/'mapping_results.json').read_bytes())['results']}
teams=json.loads((out/'team_resolutions.json').read_bytes())
rows=[]
for r in read('REVIEW'):
    key=r['internalKey']
    b=base[key]
    if key in holds or r['canonicalKey'] in holds or r['localDb']!='registry_only' or r['identity']!='confirmed':
        raise ValueError(key)
    for p in ('sa','ls'):
        x=review[key][p]
        tid=r[p+'Team']
        if not r['canonicalKey'] or str(x['id'])!=r[p+'Id'] or x['birthDate']!=r[p+'DOB'] or b['roleGroup']!=r['position']:
            raise ValueError(key)
        rows.append(dict(internal_player_key=key,internal_kind=b['kind'],canonical_player_key=r['canonicalKey'],
            card_player_name=b['playerName'],card_team_key=b['teamKey'],card_team_name=b['teamName'],
            role_group=r['position'],provider='sstats_'+p,provider_player_id=r[p+'Id'],
            provider_player_name=x['name'],provider_birth_date=x['birthDate'],provider_team_id=tid or None,
            provider_team_name=teams[key.rsplit(':',1)[0]][p+'Team']['name'] if tid else None,
            match_method='registry_review',match_confidence=x['score'],status='candidate',
            evidence=dict(identity=r['identity'],teamMembership=r['teamMembership'],roster=bool(tid),
                          ownerApproved=False,decision=r['decision'],pair=[r['saId'],r['lsId']]),
            source_snapshot='B9_4_1_REVIEW.csv'))
if len(rows)!=132 or len({(r['internal_player_key'],r['provider']) for r in rows})!=132:
    raise ValueError('Unexpected batch')
(docs/'B9_6_CANDIDATES.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
