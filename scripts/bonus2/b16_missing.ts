import { readFileSync,readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluatePerformance } from '../../lib/bonus2/performance/evaluator';
import { getPerformanceRulesV3 } from '../../lib/bonus2/performance/config_v3';
import { statsFor } from '../../lib/bonus2/apply/automation';
import { meaningful } from '../../lib/bonus2/apply/stability';
import assert from 'node:assert/strict';
const rules=getPerformanceRulesV3();
function assess(st:Record<string,unknown>,pos:string) {
 const player={id:'1',playerId:'p',position:pos,kind:0,statistics:st};
 const payload={status:'OK',data:{lineups:[{gameId:'a',teamId:'b',side:1,players:[player]},{gameId:'a',teamId:'c',side:2,players:[]}]}};
 const stats=statsFor({flash:'a',team:'b',side:1,player:'p'},payload);
 if(!stats?.positionGroup)return;
 const ev=evaluatePerformance({stats,position:stats.positionGroup,rarity:'common',rules});
 return {stats,ev,hash:meaningful(stats,stats.positionGroup,ev.finalizableNow)};
}
const base={minutesPlayed:6,goals:0,assists:0,rating:null};
const pending=assess(base,'Forward')!;
assert.equal(pending.stats.rating,null);
assert.equal(pending.ev.finalizableNow,false);
assert.equal(pending.hash,null);
assert.equal(assess({...base,goals:false},'Forward'),undefined);
const high=assess({...base,goals:3},'Forward')!;
assert.equal(high.ev.maxProvenLevel,'x2');
assert.ok(high.hash);
assert.notEqual(high.hash,assess({...base,goals:3,rating:9},'Forward')!.hash);
console.log('OK: null, неверный тип, неопределённый уровень, доказанный ×2, смена данных');
if(process.argv.includes('--sample')){
 const files=readdirSync(tmpdir()).filter(x=>/^b16stats_[0-9a-f]{12}\.json$/.test(x));
 const rows=files.flatMap(f=>JSON.parse(readFileSync(join(tmpdir(),f),'utf8')) as {team:string;league:string;pos:string;kind:string;stats:Record<string,unknown>|null}[]);
 const by=(key:(r:typeof rows[number])=>string)=>{const g=new Map<string,number[]>();for(const r of rows){const k=key(r);const a=g.get(k)??[0,0];a[0]!++;if(r.stats?.rating==null)a[1]!++;g.set(k,a)}return Object.fromEntries(g)};
 const fields=new Set(Object.values(rules.positions).flatMap(r=>[...r.x1,...r.x1_5,...r.x2].flatMap(c=>c.fields)));
 const missing=Object.fromEntries([...fields].map(k=>[k,rows.filter(r=>r.stats?.[k]==null).length]));
 const teams=Object.values(by(r=>r.team));
 console.log(JSON.stringify({matches:files.length,players:rows.length,missing,leagues:by(r=>r.league),positions:by(r=>r.pos),kind:by(r=>r.kind),minutes:by(r=>r.stats?.minutesPlayed==null?'?':Number(r.stats.minutesPlayed)<=10?'<=10':'>10'),teams:teams.length,affected:teams.filter(a=>a[1]).length,results:by(r=>assess(r.stats??{},r.pos)?.ev.status??'unavailable')}));
}

import manifest from '../../lib/bonus2/apply/approved-identities.json';
import { mergeForms } from '../../lib/repo/bonus2-form';
const pairs=new Map<string,Array<[string,string[]]>>();
for(const entry of Object.entries(manifest)){
 const id=entry[1][2]!;
 pairs.set(id,[...(pairs.get(id)??[]),entry]);
}
let duplicates=0;
for(const entries of pairs.values()){
 if(entries.length<2)continue;
 const forms=mergeForms([],entries.map(([key,identity])=>({key,identity,instance:key,player:'test',team:'team',position:'MID',
   rarity:'common',game:'flash',match:'match',label:'A — B',at:new Date(),stable:false,stats:{minutesPlayed:5,rating:null}})));
 assert.equal(forms.length,1);
 assert.equal(forms[0]?.instanceIds?.length,entries.length);
 assert.equal(forms[0]?.lastMatches.length,1);
 assert.equal(forms[0]?.lastMatches[0]?.performanceMultiplier,null);
 duplicates++;
}
assert.ok(duplicates);
console.log('Пары без дублей',duplicates);
