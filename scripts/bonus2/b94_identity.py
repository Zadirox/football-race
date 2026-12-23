"""B9.4. Только локальные файлы и проба в pg_temp. Нет режима применения."""
import csv
import html
import json
import os
import subprocess
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

root = Path(__file__).resolve().parents[2]
docs = root / 'docs/bonus-2.0'
cache = root / 'data/bonus2/cache'
out = root.parent / 'audit_bonus_2_0/data/bonus2/out'


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def require(ok, detail):
    if not ok:
        raise ValueError(detail)


def norm(name):
    name = html.unescape(name or '').casefold().translate(str.maketrans('øłđı', 'oldi'))
    return ''.join(x for x in unicodedata.normalize('NFKD', name) if x.isalnum())


def save(name, records):
    with (docs/name).open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(records[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(records)


versions = []
for name in ['mapping_results.json','mapping_results.upgraded.json','mapping_results_enriched.json']:
    rows = read(out/name)['results']
    m = {x['internalKey']:x for x in rows}
    require(len(m)==len(rows)==690, name)
    versions.append(m)
base = versions[0]
teams = read(out/'team_resolutions.json')
page = (docs/'bonus2_manual_review_b8.html').read_text(encoding='utf8')
review = {i['internalKey']:i for i in json.JSONDecoder().raw_decode(page.split('const DATA = ',1)[1])[0]['items']}
with (docs/'B9_2_BATCH_PROPOSALS.csv').open(encoding='utf-8-sig') as f:
    batch = {i['internalKey']:i for i in csv.DictReader(f)}
prior = {k for k,r in base.items() if r['finalStatus']=='auto_confirmed'}
require(len(prior)==435 and set(base)-prior==set(review) and len(batch)==146, 'Состав пакета')
require(set(batch)=={k for k,i in review.items() if i['reviewGroup']=='batch'}, 'Иная очередь')

sources = ('sa','ls')
raw = defaultdict(list)
games = defaultdict(set)
for f in sorted(cache.glob('*Players_*')):
    p = 'ls' if '_Ls_' in f.name else 'sa'
    tid = f.name.split('teamId=')[1].split('_')[0] if 'teamId=' in f.name else None
    for x in read(f)['data']['data'] or []:
        raw[p,str(x['id'])].append((tid,x))
for f in cache.glob('*GameLineups*'):
    for line in read(f)['data']['data']['lineups']:
        for x in line['players']:
            games[str(x.get('playerId'))].add((line['teamId'],line['gameId']))

pairs, groups, owners, mentions = {}, defaultdict(list), defaultdict(set), defaultdict(set)
for k,r in base.items():
    pair = tuple(str(r[p]['selected']['id']) if k in prior else review[k][p+'Id'] for p in sources)
    pairs[k] = pair
    if all(pair):
        groups[pair].append(k)
    for p,pid in zip(sources,pair):
        if pid:
            owners[p,pid].add(pair)
        for v in versions:
            selected = v[k][p]['selected']
            require(not selected or str(selected['id'])==pid, (k,p,'смена ID'))
            for alt in v[k][p]['topCandidates']:
                mentions[p,str(alt['id'])].add(k)
require(all(len(s)==1 for s in owners.values()), 'Один ID связан с разными парами')
for pair,keys in groups.items():
    require(len(keys)==len({base[k]['kind'] for k in keys}), (pair,keys))

audit, pending, residual, staged = [], [], [], []
for k,r in sorted(base.items()):
    i = review.get(k,{})
    team = teams[k.rsplit(':',1)[0]]
    a,b = pairs[k]
    linked = groups.get((a,b),[])
    canonical = next((key for key in linked if key in prior),None)
    if not canonical and linked:
        canonical = min(linked,key=lambda key:(key not in batch,key))
    ids = [str(team['saTeam']['id']),str(team['lsTeam']['uniqueId'])]
    member, births, alternatives, overlaps, candidates = [], [], set(), set(), []
    for p,pid,tid in zip(sources,(a,b),ids):
        x = r[p]['selected'] if k in prior else i[p]
        candidates.append(x)
        entries = raw[p,pid]
        member.append(any(t==tid for t,_ in entries))
        dates = {(z.get('birthDate') or z.get('birthdate') or '')[:10] for _,z in entries} - {''}
        if pid:
            require(entries and x and str(x['id'])==pid and dates=={x['birthDate']}, (k,p,dates))
            overlaps.update(p+':'+key for key in mentions[p,pid] if pairs[key]!=(a,b))
        births.append(x['birthDate'] if x else '')
        for v in versions:
            for alt in v[k][p]['topCandidates']:
                if str(alt['id'])!=pid:
                    alternatives.add(f"{p}:{alt['id']} {alt['name']} {alt.get('birthDate') or '—'}")
                    if pid and alt.get('birthDate') and alt['birthDate']==births[-1]:
                        require(k in prior and len(linked)==1, (k,'конкурирующая дата'))
                        alternatives.add('Проверить совпадение дат, прежняя запись не изменена')
    sa,ls = candidates
    match_games = [game for tid,game in sorted(games[b]) if tid==ids[1]]
    actual = member[0] or member[1] or bool(match_games)
    same = bool(a and b and births[0]==births[1] and births[0])
    # Не подменяем участие в сборной гражданством или выступлением за клуб.
    if not a or not b:
        need = 'Нет '+('SA и LS' if not a and not b else ('SA' if not a else 'LS'))
    elif not same:
        need = 'Расхождение дат рождения'
    elif not actual:
        need = 'Нужен состав сборной, есть только клуб или страна'
    else:
        need = ''
    if k in batch:
        for p,pid in zip(sources,(a,b)):
            for j in mentions[p,pid]:
                if pairs[j]==(a,b):
                    continue
                for v in versions:
                    winner = v[j][p]['selected']
                    for alt in v[j][p]['topCandidates']:
                        if str(alt['id'])==pid:
                            require(winner and winner['score']>alt['score'] and
                                    winner['birthDate']!=alt.get('birthDate'), (k,j,'неясная альтернатива'))
        require(not need and member[0] and i['ls']['context'] and not i['issues'], k)
        require(batch[k]['saId']==a and batch[k]['lsId']==b and batch[k]['birthDate']==births[0], k)
        require(norm(r['playerName'])==norm(ls['name']), k)
    if k in prior:
        require(not need,k)
    group = ('База' if k in prior else 'Проба' if k in batch else
             'Внешние данные' if need else 'На рассмотрение')
    hints = [h['clubKey'] for h in i.get('clubAutoHints',[])]
    for hint in hints:
        require(pairs[hint]==(a,b), (k,hint))
    variants = set()
    for p,pid in zip(sources,(a,b)):
        for _,z in raw[p,pid]:
            variants.update(filter(None,[z.get('name'),z.get('shortName'),
                ' '.join(filter(None,[z.get('firstName'),z.get('lastName')]))]))
    exact = norm(r['playerName']) in {norm(v) for v in variants}
    corroboration = ('Обе заявки' if all(member) else 'Состав SA' if member[0] else
                     'Состав LS' if member[1] else 'Протокол' if match_games else 'Нет состава')
    row = dict(internalKey=k,player=r['playerName'],team=r['teamName'],position=r['roleGroup'],
               group=group,reason=need,teamProof=corroboration,
               nameCheck='Есть полное совпадение' if exact else 'Сверить вариант имени',
               aliases=" | ".join(sorted(variants)),saId=a,lsId=b,saName=sa and sa['name'],lsName=ls and ls['name'],
               saDOB=births[0],lsDOB=births[1],saRoster=int(member[0]),lsRoster=int(member[1]),
               saTeam=ids[0] if member[0] else '',lsTeam=ids[1] if member[1] else '',
               canonicalProposal=canonical if same else '',otherCard='|'.join(j for j in linked if j!=k),
               clubHints='|'.join(hints),lsRole=ls and ls.get('role'),
               gamesForTeam='|'.join(match_games),otherGames='|'.join(sorted(game for tid,game in games[b] if tid!=ids[1])),
               lineupHints='|'.join(h['name']+' '+h['lsId']+' '+h['team'] for h in i.get('lineupHints',[])),
               alternatives='|'.join(sorted(alternatives)),mentionedElsewhere='|'.join(sorted(overlaps)),
               flags='|'.join(i.get('issues',[])))
    audit.append(row)
    if k not in prior and k not in batch:
        (residual if need else pending).append(row)
        continue
    # Модель полного справочника обоих источников, не снимок боевой БД.
    for p,x,tid,is_member in zip(sources,candidates,ids,member):
        staged.append(dict(internal_player_key=k,internal_kind=r['kind'],canonical_player_key=canonical,
            card_player_name=r['playerName'],card_team_key=r['teamKey'],card_team_name=r['teamName'],
            role_group=r['roleGroup'],provider='sstats_'+p,provider_player_id=str(x['id']),
            provider_player_name=x['name'],provider_birth_date=x['birthDate'],
            provider_team_id=tid if is_member else None,
            provider_team_name=team[p+'Team']['name'] if is_member else None,
            match_method='registry' if k in prior else 'b94_dry_run',match_confidence=x['score'],
            status='auto_confirmed' if k in prior else 'candidate',
            evidence={'pair':[a,b],'roster':is_member,'alternatives':sorted(alternatives)},
            source_snapshot='mapping_results.json' if k in prior else 'B9_2_BATCH_PROPOSALS.csv'))

save('B9_4_AUDIT.csv',audit)
save('B9_4_DRY_RUN.csv',[row for row in audit if row['group']=='Проба'])
save('B9_4_LOCAL_REVIEW.csv',pending)
save('B9_4_EXTERNAL.csv',residual)
print(Counter(r['group'] for r in audit), Counter(r['reason'] for r in residual))
print('Пар',len(groups),'повторов',sum(len(v)>1 for v in groups.values()))
print('Перекрёстных упоминаний у карточек пакета',sum(bool(r['mentionedElsewhere']) for r in audit if r['group']=='Проба'))

# Только пробный прогон. Никаких подключений к основной БД или произвольных DSN.
if '--dry-run' in sys.argv:
    cols = ','.join(staged[0])
    payload = json.dumps(staged, ensure_ascii=False).replace("'", "''")
    sql = f"""
    begin;
    set local search_path=pg_temp,pg_catalog;
    set local standard_conforming_strings=on;
    create temporary table trial (like public.player_provider_identities including all);
    create temporary table src as select * from jsonb_populate_recordset(null::pg_temp.trial,'{payload}'::jsonb);
    insert into pg_temp.trial ({cols}) select {cols} from pg_temp.src where status='auto_confirmed';
    create temporary table baseline as table pg_temp.trial;
    savepoint before_batch;
    insert into pg_temp.trial ({cols}) select {cols} from pg_temp.src where status='candidate';
    insert into pg_temp.trial ({cols}) select {cols} from pg_temp.src where status='candidate' on conflict do nothing;
    select count(*),count(distinct internal_player_key),count(distinct canonical_player_key),
      count(*) filter(where status='candidate') from pg_temp.trial;
    select count(*) from (select provider,provider_player_id from pg_temp.trial group by 1,2
      having count(distinct canonical_player_key)>1) bad;
    select count(*) from (select canonical_player_key,provider from pg_temp.trial group by 1,2
      having count(distinct provider_player_id)>1 or count(distinct provider_birth_date)>1) bad;
    rollback to before_batch;
    select count(*), (select count(*) from ((table pg_temp.trial except all table pg_temp.baseline)
        union all (table pg_temp.baseline except all table pg_temp.trial)) delta) from pg_temp.trial;
    rollback;
    """
    result = subprocess.run(['E:/Program Files/PostgreSQL/18/bin/psql.exe','-X','-qAtw','-v','ON_ERROR_STOP=1',
        '-h','127.0.0.1','-p','55491','-U','postgres','-d','footballrace_regression_b91'],
        input=sql.encode(),capture_output=True,env={**os.environ,'PGCLIENTENCODING':'UTF8'})
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace')[:220])
    lines = result.stdout.decode().splitlines()
    print(lines)
    require(lines==['1162|581|513|292','0','0','870|0'], 'Нарушение инвариантов пробы')
