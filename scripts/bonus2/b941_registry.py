"""Produce the local decision register. No writes to provider mappings."""
import csv
import json
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[2]
docs = root/'docs/bonus-2.0'

def read(name):
    with (docs/name).open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))

def save(name, rows):
    with (docs/('B9_4_1_'+name+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)

variants={
    'Tasos Douvikas':'Tasos / Anastasios, SA T. Douvikas',
    'Yann-Aurel Bisseck':'Yann Aurel Ludger Bisseck, LS опускает второе и третье имена',
    'Kostas Tsimikas':'Kostas / Konstantinos, SA K. Tsimikas',
    'Dimitris Kourbelis':'Dimitris / Dimitrios, D. Pelkas имеет другую фамилию и дату',
    'Fermin Lopez':'Fermín López Martín, краткое Fermín, Adrian Lopez имеет другое имя',
    'Torbjorn Heggem':'Torbjørn Lysaker Heggem, опущено Lysaker',
    'Francisco Trincao':'Francisco António Machado Mota de Castro Trincão, LS Trincao',
}
raw={}
for f in sorted((root/'data/bonus2/cache').glob('*Players_*')):
    p='ls' if '_Ls_' in f.name else 'sa'
    for x in json.loads(f.read_bytes())['data']['data'] or []:
        raw[p,str(x['id'])]=x

audit=[json.loads(a['after_row']) for a in read('B9_4_1_IMPORT.csv')]
added={(a['internal_player_key'],a['provider']):a for a in audit}
if len(added)!=292:
    raise ValueError('audit')
source=read('B9_4_AUDIT.csv')
by_key={r['internalKey']:r for r in source}
result=[]
for r in source:
    k,name,g=r['internalKey'],r['player'],r['group']
    a=raw.get(('sa',r['saId']),{})
    b=raw.get(('ls',r['lsId']),{})
    country=(b.get('country') or {}).get('name','')
    nationality=a.get('nationality','')
    geo=''
    if country and nationality and country!=nationality:
        geo='Разные названия одной страны' if {country,nationality}=={'Türkiye','Turkey'} else 'Страны различаются, гражданство не установлено по месту рождения'
    roster='+'.join(p.upper() for p in ('sa','ls') if r[p+'Roster']=='1')
    identity='confirmed'
    membership='roster_'+roster if roster else 'unverified'
    note=missing=''
    dbstatus='registry_only'
    if g=='База':
        dbstatus='auto_confirmed'
        note='Исходная запись'
        if name=='Assane Diao':
            identity='hold'
            note='Исходная запись сохранена, исключить из подтверждённых'
            missing='Различить LS rZziaoTk и vgOuY8zA (Usse Diao) с одной датой рождения по независимому документу с полным именем и привязкой к SA 400948'
    elif g=='Проба':
        for p in ('sa','ls'):
            entry=added[k,'sstats_'+p]
            if (entry['provider_player_id'],entry['provider_team_id'],entry['role_group'],entry['status']) != (r[p+'Id'],r[p+'Team'] or None,r['position'],'confirmed'):
                raise ValueError(k)
        dbstatus='confirmed'
        note='Локальный импорт B9.4.1'
    elif g=='На рассмотрение':
        if not (roster and r['saDOB'] and r['saDOB']==r['lsDOB'] and
                str(a.get('birthDate'))[:10]==r['saDOB'] and str(b.get('birthdate'))[:10]==r['lsDOB']):
            raise ValueError(k)
        note=(variants[name] if 'Сверить' in r['nameCheck'] else 'Полное имя после нормализации')+' • совпадает дата SA/LS • '+roster
    elif g=='Внешние данные':
        if r['reason'].startswith('Нужен состав'):
            club=by_key[r['otherCard']]
            if not all(r[field] and r[field]==club[field] for field in ('saId','lsId','saDOB','lsDOB')):
                raise ValueError(k)
            identity='club_reference'
            note='Пара известна по клубу, перенос на карточку сборной не подтверждён'
        elif name in ('Omari Hutchinson','Xavi Espart'):
            identity='hold'
            missing=f"Уточнить дату по независимому профилю с полным именем и обоими ID (SA {r['saDOB']}, LS {r['lsDOB']})"
        else:
            identity='unverified'
            absent=' и '.join(p.upper() for p in ('sa','ls') if not r[p+'Id'])
            missing=f'Получить {absent} ID, полное имя и дату рождения для сопоставления профилей'
        if not roster:
            missing+=(' • ' if missing else '')+f"Нужна заявка или протокол сборной {r['team']} с ID игрока и датой матча или заявки"
    else:
        raise ValueError(g)
    result.append(dict(internalKey=k,player=name,team=r['team'],position=r['position'],
        identity=identity,teamMembership=membership,localDb=dbstatus,
        canonicalKey=r['canonicalProposal'] if identity=='confirmed' else '',
        saId=r['saId'],lsId=r['lsId'],saDOB=r['saDOB'],lsDOB=r['lsDOB'],
        saTeam=r['saTeam'],lsTeam=r['lsTeam'],decision=note,missing=missing,
        saNationality=nationality,saBirthCountry=a.get('birthCountry',''),saBirthPlace=a.get('birthPlace',''),
        lsCountry=country,countryNote=geo,lsRole=r['lsRole'],aliases=r['aliases'],
        otherCard=r['otherCard'],alternatives=r['alternatives'],lineupHints=r['lineupHints'],
        flags=r['flags'],sourceGroup=g))
for label,rows,n in [('REGISTRY',result,690),('REVIEW',[r for r in result if r['sourceGroup']=='На рассмотрение'],66),
    ('MISSING',[r for r in result if r['sourceGroup']=='Внешние данные'],43),
    ('HOLD',[r for r in result if r['identity']=='hold'],3)]:
    if len(rows)!=n or (label in ('MISSING','HOLD') and not all(r['missing'] for r in rows)):
        raise ValueError(label)
    save(label,rows)
    print(label,Counter(r['identity'] for r in rows),Counter(r['teamMembership'] for r in rows))
