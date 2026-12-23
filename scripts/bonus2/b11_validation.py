"""Offline evidence from the retained B11 sample. No network access."""
from pathlib import Path
from hashlib import sha256
d=Path(__file__).resolve().parents[2]/'docs/bonus-2.0'
import os,json,csv
from collections import Counter
cache=Path(os.environ['TEMP'])/'fr-b11-verified'
games={}
for f in cache.glob('*Games_list*'):
 league=f.name.split('LeagueId=')[1].split('_')[0]
 for g in json.loads(f.read_bytes())['data']['data']:
  if g.get('flashId'):games[g['flashId']]=(league,g)
registry={r['internalKey']:r for r in csv.DictReader((d/'B9_4_1_REGISTRY.csv').open(encoding='utf-8-sig')) if r['identity']=='confirmed'}
allstats=[]
for f in sorted(cache.glob('*GameLineups*')):
 k=f.stem.split('id=')[-1]
 l,g=games[k];z=json.loads(f.read_bytes())['data']
 for t in z['data']['lineups']:
  team=g['homeTeam' if t['side']==1 else 'awayTeam']
  for player in t['players']:
   st=player['statistics'] or {}
   if not st.get('minutesPlayed'):continue
   matches=[r for r in registry.values() if r['lsId']==player['playerId'] and r['saTeam']==str(team['id']) and (r['lsTeam'] or t['teamId'])==t['teamId']]
   allstats.append((k,team,t,player,st,matches))

assert len(games)==276 and len(allstats)==310
assert all(str(g['season']['league']['id'])==l and g['statusName']=='Finished' for l,g in games.values())
assert len({g['id'] for l,g in games.values()})==len(games)
def save(name,records):
 with (d/f'B11_{name}.csv').open('w',encoding='utf-8-sig',newline='') as f:
  writer=csv.DictWriter(f,fieldnames=records[0],lineterminator=chr(10))
  writer.writeheader()
  writer.writerows(records)
fields='minutesPlayed rating goals assists saves goalsConceded penaltiesSaved tacklesWon interceptions clearances keyPasses dribblesWon shotsOnTarget passesTotal passesAccurate'.split()
metrics=[]
for field in fields:
 values=[s[field] for _,_,_,_,s,_ in allstats if s[field] is not None]
 assert all(type(v) in ((int,float) if field=='rating' else (int,)) and v>=0 for v in values)
 metrics.append(dict(field=field,type='number' if field=='rating' else 'integer',present=len(values),
                   nulls=len(allstats)-len(values),positive=sum(v>0 for v in values),min=min(values),max=max(values)))
save('FIELDS',metrics)
for k,team,t,p,s,matched in allstats:
 assert len(matched)<=1 and p['id']==s['lineupPlayerId'] and t['id']==p['lineupId']
 assert p['playerId'] and team['id'] and team['flashId']==t['teamId'] and t['gameId']==k
 assert all(s[a]<=s[b] for a,b in [('tacklesWon','tacklesTotal'),('dribblesWon','dribblesTotal'),
                                    ('passesAccurate','passesTotal'),('shotsOnTarget','totalShots')])
 if s['minutesPlayed']==90:
  assert s['goalsConceded']==games[k][1]['awayResult' if t['side']==1 else 'homeResult']
samples=[]
for k in sorted({row[0] for row in allstats}):
 league,g=games[k]
 subset=[row for row in allstats if row[0]==k]
 assert sum(s['goals']+s['goalsOwn'] for _,_,_,_,s,_ in subset)==g['homeResult']+g['awayResult']
 data=json.loads(next(cache.glob('*GameLineups*'+k+'*')).read_bytes())['data']['data']
 assert {t['side'] for t in data['lineups']}=={1,2}
 if k=='6JLye6uf':
  assert data==json.loads((cache/'initial_6JLye6uf.json').read_bytes())['data']['data']
  detail=json.loads(next(cache.glob('*Games_1550218*')).read_bytes())['data']['data']['game']
  assert all(g[f]==detail[f] for f in ['id','flashId','statusName','dateUtc','homeResult','awayResult'])
 samples.append(dict(league=league,finished=sum(l==league for l,g in games.values()),gameId=g['id'],flashId=k,
  status=g['statusName'],homeId=g['homeTeam']['id'],awayId=g['awayTeam']['id'],appearances=len(subset),
  linked=sum(bool(row[-1]) for row in subset),linkedWithoutRating=sum(bool(row[-1]) and row[-2]['rating'] is None for row in subset),
  updatedAt=' / '.join(t['updatedAt'] for t in data['lineups']),
  payload_digest=sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()))
save('MATCHES',samples)
save('MANUAL',[dict(position=m[0]['position'],playerId=p['playerId'],**{n:s[n] for n in fields})
 for k,_,_,p,s,m in allstats if k=='6JLye6uf' and m and p['playerId'] in {'xjK7spn1','OYrb8EBS','W4myUVXR','6BYm6GqL','8nDLItn7'}])
print('Verified',len(samples),len(metrics),len(allstats))
