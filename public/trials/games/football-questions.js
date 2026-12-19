import {players,player,clubs,nations,roles,leagueNames} from './football-2026.js';
import {curatedStars} from './football-stars-v52.js';
import {hasCurrentPortrait} from './football-art.js';
export function shuffle(items,rng){
 const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.min(i,Math.floor(rng()*(i+1)));[a[i],a[j]]=[a[j],a[i]]}return a;
}
const combos=(a,n)=>!n?[[]]:a.flatMap((x,i)=>combos(a.slice(i+1),n-1).map(y=>[x,...y]));
export const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const pick=(a,r)=>a[Math.min(a.length-1,Math.floor(r()*a.length))];
const nameOption=p=>({id:p.id,label:p.name});
const clubOption=id=>({id,label:clubs[id]});
const fact=(label,value)=>({label,value});
// Readable phrases for the frozen 2026/27 snapshot, not today's transfers.
export const leaguePlace=Object.freeze({
 ENG:'в английской Премьер-лиге',ESP:'в испанской Ла Лиге',
 GER:'в немецкой Бундеслиге',ITA:'в итальянской Серии А',FRA:'во французском чемпионате',
});
export const oddPrompt=league=>league==='FRA'?'Трое играют во французском чемпионате. Кто играет в другом?':'Трое играют '+(leaguePlace[league]??'в одном чемпионате')+'. Кто играет в другом чемпионате?';
const byId=([id])=>player[id]&&hasCurrentPortrait(id);
const join=entries=>Object.freeze(entries.filter(byId).map(([id,tier])=>Object.freeze({...player[id],tier})));
export const ultraPlayers=join(Object.entries(curatedStars));
export const fanPlayers=Object.freeze(ultraPlayers.filter(x=>x.tier!=='B'));
const uLeg=Object.keys(leagueNames).filter(x=>ultraPlayers.filter(p=>p.league===x).length>=4);
const anchorClubs=[...new Set(ultraPlayers.map(p=>p.club))];
const byClub=Object.fromEntries(anchorClubs.map(c=>[c,ultraPlayers.filter(p=>p.club===c)]));
const hasRoute=(p,cs)=>{let ix=-1;return cs.every(c=>{const next=p.route.indexOf(c,ix+1);if(next<0)return false;ix=next;return true})};
const distance=(p,x)=>4*(p.club===x.club)+3*(p.role===x.role)+3*(p.nation===x.nation)+2*(p.league===x.league);
const historyEntries=pool=>pool.filter(p=>p.route.length>=3&&new Set(p.route).size===p.route.length&&p.route.every(c=>Object.hasOwn(clubs,c)));
const histories=historyEntries(ultraPlayers);
const routes=histories.flatMap(p=>combos(p.route,3).filter(cs=>ultraPlayers.filter(q=>hasRoute(q,cs)).length===1).map(cs=>({p,cs})));
function choice(kind,p,pred,clues,r,candidates){
 const options=candidates.filter(x=>x.id!==p.id&&!pred(x)).map(x=>({x,w:distance(p,x)+r()*3})).sort((a,b)=>b.w-a.w).slice(0,9).map(x=>x.x);
 if(options.length<3||!pred(p))throw Error('Malformed football question');
 return {kind,source:p.id,correct:p.id,opts:shuffle([p,...shuffle(options,r).slice(0,3)],r).map(nameOption),clues};
}
function primary(p,r,pool){
 const pr=x=>x.club===p.club&&x.role===p.role&&x.nation===p.nation;
 const exact=players.filter(pr).length>1;
 const pred=x=>pr(x)&&(!exact||x.number===p.number);
 return {...choice('profile',p,pred,[fact('Клуб в ЛЧ',clubs[p.club]),fact('Страна',nations[p.nation]),fact('Позиция',roles[p.role]),...(exact?[fact('Номер в ЛЧ','№'+p.number)]:[])],r,pool),pattern:exact?'profile-number':'profile'};
}
function career(p,r,pool,prevOnly){
 const earlier=p.route.slice(0,-1), clubsText=earlier.map(x=>clubs[x]).join(' · ');
 if(prevOnly&&earlier.length&&pool.filter(x=>x.nation===p.nation&&hasRoute(x,earlier)).length===1)
  return {...choice('profile',p,x=>x.nation===p.nation&&hasRoute(x,earlier),[fact('Ранее выступал',clubsText),fact('Страна',nations[p.nation])],r,pool),pattern:'previous'};
 if(p.feat&&pool.filter(x=>x.feat===p.feat).length===1)
  return {...choice('profile',p,x=>x.feat===p.feat,[fact('Подсказка',p.feat),fact('Страна',nations[p.nation])],r,pool),pattern:'achievement'};
 return primary(p,r,pool);
}
export function generateFan(rng,rounds=5){
 if(fanPlayers.length<rounds+3)throw Error('Недостаточно проверенных портретов для турнира');
 const modern=shuffle(fanPlayers,rng);
 const candidates=fanPlayers.filter(p=>p.route.length>=2&&(p.route.slice(0,-1).length>=2||p.feat));
 const history=pick(candidates,rng);
 if(!history)return modern.slice(0,rounds).map(p=>primary(p,rng,fanPlayers));
 const list=modern.filter(p=>p.id!==history.id).slice(0,rounds-1).map(p=>primary(p,rng,fanPlayers));
 list.splice(Math.floor(rng()*rounds),0,career(history,rng,fanPlayers,rng()<.5));
 return list;
}
function orderRound(r,p){
 const cs=shuffle(p.route,r).slice(0,3).sort((a,b)=>p.route.indexOf(a)-p.route.indexOf(b)), alt=shuffle(cs,r);
 if(same(cs,alt))alt.push(alt.shift());
 return {kind:'order',clues:[fact('Игрок',p.name)],choices:alt.map(clubOption),correct:cs,source:p.id};
}
function oddRound(r,avoid){
 const league=pick(uLeg,r), candidates=ultraPlayers.filter(p=>p.league===league&&p.id!==avoid);
 const p=pick(ultraPlayers.filter(p=>p.league!==league&&p.id!==avoid),r), alike=shuffle(candidates,r).slice(0,3);
 return {kind:'odd',correct:p.id,source:p.id,opts:shuffle([p,...alike],r).map(nameOption),clues:[fact('Чемпионат троих',leagueNames[league])],league};
}
export function uniqueMatch(ids,cs){
 const answer=ids.map(id=>player[id]?.club);
 return new Set(answer).size===ids.length&&answer.every(x=>cs.includes(x))?[answer]:[];
}
function matchRound(r){
 const c=shuffle(anchorClubs,r).slice(0,3), ps=shuffle(c.map(id=>pick(byClub[id],r)),r);
 return {kind:'match',clues:[],choices:shuffle(c,r).map(clubOption),rows:ps.map(nameOption),correct:ps.map(p=>p.club)};
}
function transferRound(r,avoid){
 const candidates=routes.filter(x=>x.p.id!==avoid);
 const {p,cs}=pick(candidates,r);
 return {...choice('transfer',p,x=>hasRoute(x,cs),[fact('Клубы по порядку',cs.map(c=>clubs[c]).join(' → '))],r,ultraPlayers),archiveClubIds:cs};
}
function crossRound(r,pool){
 const p=pick(pool,r);
 const sameField=x=>x.league===p.league&&x.role===p.role&&x.nation===p.nation;
 const hasTwin=players.filter(sameField).length>1;
 const inClub=players.filter(x=>sameField(x)&&x.club===p.club).length>1;
 return {...choice('cross',p,x=>sameField(x)&&(!hasTwin||x.club===p.club)&&(!inClub||x.number===p.number),
 [fact('Чемпионат',leagueNames[p.league]),fact('Страна',nations[p.nation]),fact('Позиция',roles[p.role]),...(hasTwin?[fact('Клуб в ЛЧ',clubs[p.club])]:[]),...(inClub?[fact('Номер в ЛЧ','№'+p.number)]:[])],r,ultraPlayers),exactClub:hasTwin,exactNumber:inClub};
}
export function generateUltra(rng){
 if(histories.length<2||new Set(routes.map(x=>x.p.id)).size<2||anchorClubs.length<3||uLeg.length<2)throw Error('Недостаточно проверенных портретов для экзамена');
 const p=pick(histories,rng), odd=oddRound(rng,p.id), t=transferRound(rng,p.id);
 return [orderRound(rng,p),odd,matchRound(rng),t,crossRound(rng,ultraPlayers.filter(x=>![p.id,odd.source,t.source].includes(x.id)))];
}
export function explain(q){
 if(q.kind==='order')return q.correct.map(id=>clubs[id]).join(' → ');
 if(q.kind==='match')return q.rows.map((row,i)=>row.label+' · '+clubs[q.correct[i]]).join(' / ');
 return player[q.correct].name;
}
