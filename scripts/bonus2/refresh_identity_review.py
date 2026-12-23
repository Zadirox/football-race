"""B9.2. Обновление данных автономного HTML без сетевого доступа.
Запуск из корня B9: python scripts/bonus2/refresh_identity_review.py [путь к data/bonus2/out]
Шаблон — существующий HTML B9.2. Основной список и статусы зафиксированы в пакете B7.1.
"""
import csv
import html
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

root = Path(__file__).resolve().parents[2]
docs = root / 'docs/bonus-2.0'
cache = root / 'data/bonus2/cache'
out = Path(sys.argv[1]) if len(sys.argv)>1 else root.parent/'audit_bonus_2_0/data/bonus2/out'
target = docs / 'bonus2_manual_review_b8.html'
page = target.read_text(encoding='utf8')
prefix, tail = page.split('const DATA = ',1)
data, end = json.JSONDecoder().raw_decode(tail)


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def norm(value):
    text = html.unescape(value or '').lower().translate(str.maketrans('øłđı','oldi'))
    return re.sub('[^a-z0-9]', '', unicodedata.normalize('NFKD', text))


def records(path):
    obj = read(path)
    assert obj['__cache']['status']==200 and obj['data']['status']=='OK', path
    return obj['data']['data'] or []


def selected(row, source):
    return row[source]['selected'] or {}


def dob(x):
    return (x.get('birthDate') or x.get('birthdate') or '')[:10]


def names(x):
    return {norm(x.get('name')),norm((x.get('firstName') or '')+(x.get('lastName') or ''))} - {''}


def country(x):
    return x.get('nationality') or (x.get('country') or {}).get('name')


sources = ['mapping_results.json','mapping_results.upgraded.json','mapping_results_enriched.json']
versions = [{r['internalKey']:r for r in read(out/name)['results']} for name in sources]
base, upgraded, enriched = versions
teams = read(out/'team_resolutions.json')
package = {i['internalKey']:i for i in read(docs/'B7_1_IDENTITY_MANUAL_REVIEW_PACKAGE.json')['items']}
assert len(package)==len(data['items'])==255 and set(package)=={i['internalKey'] for i in data['items']}
assert all(set(m)==set(base) for m in versions)

players = {p:defaultdict(list) for p in ('sa','ls')}
team_names = {p:{} for p in players}
for f in sorted(cache.glob('*Teams_*')):
    p = 'ls' if '_Ls_' in f.name else 'sa'
    for x in records(f):
        team_names[p][str(x['uniqueId' if p=='ls' else 'id'])]=x['name']
for f in sorted(cache.glob('*Players_*')):
    p = 'ls' if '_Ls_' in f.name else 'sa'
    roster = re.search(r'teamId=([^_]+)_',f.name)
    for x in records(f):
        players[p][str(x['id'])].append((x,roster[1] if roster else None,f.name))
for f in sorted(cache.glob('*Games_list*')):
    for game in records(f):
        for side in ['homeTeam','awayTeam']:
            club=game.get(side) or {}
            if club.get('flashId') and club.get('name'):
                team_names['ls'].setdefault(club['flashId'],club['name'])
lineups = defaultdict(set)
protocols = []
for f in cache.glob('*GameLineups*'):
    for line in records(f)['lineups']:
        for x in line.get('players') or []:
            if x.get('playerId'):
                lineups[str(x['playerId'])].add(str(line['gameId']))
                protocols.append((x,line['teamId'],f.name))

roles={'GK':'Goalkeeper','DEF':'Defender','MID':'Midfielder','FWD':'Forward'}
by_name = {p:defaultdict(set) for p in players}
for p, index in players.items():
    for pid, entries in index.items():
        for name in names(entries[0][0]):
            by_name[p][name].add(pid)


def lookup(k,p,other):
    r = enriched[k]
    team = teams[k.rsplit(':',1)[0]]
    national = r['kind']=='national'
    tid = str(team[p+'Team']['uniqueId' if p=='ls' else 'id'])
    def context(pid):
        return any(t==tid or (national and country(x)==team['reg']['country']) or
                   (not national and str(x.get('currentTeamId'))==tid)
                   for x,t,_ in players[p][pid])
    pick = selected(r,p)
    origin = 'Реестр'
    # Не подставляем первый результат поисковой выдачи. Допускаем только
    # единственный вариант в контексте команды/страны с полным именем или датой.
    tops = {str(x['id']):x for x in r[p]['topCandidates']}
    if not pick:
        candidates = set()
        pool = by_name[p][norm(r['playerName'])] | set(tops)
        if dob(other):
            pool.update(pid for pid,rows in players[p].items() if dob(rows[0][0])==dob(other))
        for pid in pool:
            x = players[p][pid][0][0]
            same_date = dob(other) and dob(other)==dob(x)
            full = norm(r['playerName'])
            short = norm(r['playerName'][0]+r['playerName'].split()[-1])
            name_match = full in names(x) or short in names(x) or norm(other.get('name')) in names(x)
            if context(pid) and (full in names(x) or (name_match and (same_date or pid in tops)) or
                                 (same_date and pid in tops)):
                candidates.add(pid)
        if dob(other):
            by_date={pid for pid in candidates if dob(players[p][pid][0][0])==dob(other)}
            if by_date:
                candidates=by_date
        if len(candidates)!=1:
            return None
        pid = next(iter(candidates))
        pick = tops.get(pid,{'id':pid})
        origin = 'Вариант из кэша'
    pid = str(pick['id'])
    entries = players[p][pid]
    x = entries[0][0]
    rosters = sorted({t for _,t,_ in entries if t})
    current = str(x.get('currentTeamId') or '')
    team_ids = sorted(set(rosters + ([current] if current else [])))
    labels = [team_names[p].get(t,'Команда')+' ['+t+']' for t in team_ids]
    if country(x):
        labels.append('Страна: '+country(x))
    return dict(id=pid,name=html.unescape(x['name']),team=' · '.join(labels),country=country(x),
                birthDate=dob(x),role=x.get('role'),score=pick.get('score'),origin=origin,
                context=context(pid),roster=tid in rosters, evidence=pick.get('evidence',{}),
                files=[f for _,_,f in entries], games=sorted(lineups[pid]) if p=='ls' else [],
                conflict=len({dob(a) for a,_,_ in entries if dob(a)})>1 or
                         bool(dob(pick) and dob(pick)!=dob(x)) or
                         any(selected(v[k],p) and str(selected(v[k],p)['id'])!=pid for v in versions))


def pair_fields(k):
    result={}
    for p in players:
        x=selected(base[k],p)
        if x:
            assert players[p].get(str(x['id']))
        result[p+'Id']=str(x['id']) if x else None
        result[p+'Name']=html.unescape(x['name']) if x else None
        result[p+'Score']=x.get('score')
    return result


for item in data['resolvedFromOld150']:
    item.update(pair_fields(item['internalKey']))
for item in data['items']:
    k=item['internalKey']
    r=enriched[k]
    assert item['finalStatus']==base[k]['finalStatus']==package[k]['finalStatus']
    assert item['playerName']==r['playerName'] and item['teamName']==r['teamName']
    for hint in item['clubAutoHints']:
        hint.update(pair_fields(hint['clubKey']))
    sa=lookup(k,'sa',selected(r,'ls'))
    ls=lookup(k,'ls',sa or {})
    if not sa and ls:
        sa=lookup(k,'sa',ls)
    item.update(sa=sa,ls=ls)
    item['lineupHints']=[]
    if not ls:
        for x,tid,source in protocols:
            # Инициалы и позиция в клубном матче — только подсказка, не ID сборной.
            label=x.get('playerName') or ''
            if not label.endswith('.') or ' ' not in label:
                continue
            last,initial=label.rsplit(' ',1)
            full=norm(item['playerName'])
            if not full.endswith(norm(last)) or not full.startswith(norm(initial)):
                continue
            if x.get('position') not in (roles[item['roleGroup']], 'Striker' if item['roleGroup']=='FWD' else ''):
                continue
            item['lineupHints'].append(dict(lsId=str(x['playerId']),name=label,role=x['position'],
                team=team_names['ls'].get(tid,tid),file=source))
    for p in players:
        x=item[p] or {}
        for field in ['id','name','team','score']:
            item[p+field.title()]=x.get(field)
    def joined(field):
        return ' · '.join(p.upper()+': '+str(item[p][field]) for p in players
                          if item[p] and item[p].get(field) not in (None,''))
    item.update(candidateId=joined('id'),candidateName=joined('name'),candidateTeam=joined('team'),
                confidence=joined('score'),registryStatus=r['finalStatus'])
    item['alternatives']=[dict(source=p.upper(),id=str(x['id']),name=x['name'],score=x.get('score'),
                               birthDate=dob(x)) for p in players for x in r[p]['topCandidates']
                          if str(x['id'])!=item[p+'Id'] and str(x['id']) in players[p]]

# Рекомендация возможна только при согласии независимых полей обоих источников.
# Уникальность проверяем внутри команды, включая карточки вне очереди 255.
counts=Counter()
for k,r in enriched.items():
    for p in players:
        pid=selected(r,p).get('id')
        if pid:
            counts[k.rsplit(':',1)[0],p,str(pid)]+=1
for i in data['items']:
    k=i['internalKey']
    a,b=i['sa'] or {},i['ls'] or {}
    issues=[]
    if not a or not b:
        issues.append('Нет пары SA/LS')
    if not dob(a) or not dob(b):
        issues.append('Не хватает даты рождения')
    elif dob(a)!=dob(b):
        issues.append('Даты рождения различаются')
    if a.get('country') and b.get('country') and a['country']!=b['country']:
        issues.append('Разные страны SA и LS')
    if not a.get('roster'):
        issues.append('Нет в составе SA этой команды')
    if not b.get('context'):
        issues.append('Не подтверждена команда или страна LS')
    if b.get('role')!=roles[i['roleGroup']]:
        issues.append('Позиция LS не совпала или неизвестна')
    if norm(b.get('name'))!=norm(i['playerName']):
        issues.append('Нужно сверить написание имени LS')
    if (a.get('evidence',{}).get('nameScore') or 0)<92:
        issues.append('Не подтверждено сильное совпадение имени SA')
    if any(x.get('conflict') for x in (a,b)):
        issues.append('Противоречие кэша или версий')
    if any(counts[k.rsplit(':',1)[0],p,i[p+'Id']]>1 for p in players):
        issues.append('Повтор ID внутри команды')
    if any(h[p+'Id'] and i[p+'Id'] and h[p+'Id']!=i[p+'Id'] for h in i['clubAutoHints'] for p in players):
        issues.append('Клубная подсказка расходится')
    if a and b and any(x['birthDate']==dob(a) and dob(a) for x in i['alternatives']):
        issues.append('Альтернатива с той же датой')
    if i['registryStatus']!='auto_confirmed':
        issues.append('Обогащённый реестр не подтвердил пару')
    i['issues']=issues
    i['reviewGroup']='batch' if not issues else ('external' if not a or not b or not dob(a) or not dob(b) or dob(a)!=dob(b) else 'manual')
s=data['summary']
s.update({p:sum(bool(i[p]) for i in data['items']) for p in players})
s.update({g:sum(i['reviewGroup']==g for i in data['items']) for g in ['batch','manual','external']})
s['lineupOnly']=sum(bool(i['lineupHints']) and not i['candidateId'] for i in data['items'])
s['both']=sum(bool(i['sa'] and i['ls']) for i in data['items'])
s['anyId']=s['sa']+s['ls']-s['both']
data['generatedAt']='2026-12-23'
data['sources']=sources+['team_resolutions.json','data/bonus2/cache']
raw=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
target.write_text(prefix+'const DATA = '+raw+tail[end:],encoding='utf8')
with (docs/'B9_2_BATCH_PROPOSALS.csv').open('w',encoding='utf-8-sig',newline='') as f:
    cols='internalKey playerName teamName roleGroup saId saName saTeam saScore lsId lsName lsTeam lsScore'.split()
    writer=csv.writer(f)
    writer.writerow(cols+['birthDate','lsRole','decision'])
    for i in data['items']:
        if i['reviewGroup']=='batch':
            writer.writerow([i[x] for x in cols]+[dob(i['sa']),i['ls']['role'],''])
print(s)
