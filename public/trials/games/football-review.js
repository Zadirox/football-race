import {clubBadgePath} from './football-club-crests.js';
import {player,clubs,nations,roles,leagueNames,checkedSources} from './football-2026.js';
import {nations as flagCodes} from './football-data.js';
import {currentPortraits} from './football-portrait-index.js';

import {oddPrompt} from './football-questions.js';

const root='assets/game/football/';
const reviewFlags=new Set('ALG ARG ARM AUT BEL CAN CMR COD CRO DEN GER GHA GRE HUN ITA JPN MAR MLI NOR POL POR SCO SUI SVK SVN TUR UKR URU'.split(' '));
export const flagFor=code=>Object.hasOwn(flagCodes,code)?root+'flag-'+code.toLowerCase()+'.webp':
 reviewFlags.has(code)?root+'review-flags/'+code.toLowerCase()+'.webp':undefined;
const clubCard=id=>({label:clubs[id]??'Не выбрано',...(clubBadgePath(id)?{badge:clubBadgePath(id)}:{})});
function playerCard(id,club=false){
 const p=player[id];if(!p)return {label:'Не выбрано'};
 return {label:club?p.name+' · '+clubs[p.club]:p.name,
  image:root+currentPortraits[id],
  ...(club&&clubBadgePath(p.club)?{badge:clubBadgePath(p.club)}:{}),
  ...(flagFor(p.nation)?{flag:flagFor(p.nation)}:{})};
}
const pct=(a,r)=>r?Math.round(a/r*100):0;
export function footballReview(s,types){
 if(!s?.result||!Array.isArray(s.reviewAnswers))return null;
 const shown=new Set(Array.isArray(s.presented)?s.presented:[]);
 const saved=new Map(s.reviewAnswers.filter(a=>Number.isInteger(a.index)&&a.index>=0&&a.index<s.questions.length).map(a=>[a.index,a]));
 const total=s.questions.length, answered=[...saved.values()].filter(a=>a.submitted).length, correct=s.right;
 // Match accounting includes all scheduled rounds; review details only reveal
 // questions confirmed to have been shown or answered. Those are different sets.
 const rows=s.questions.map((q,index)=>{
  const a=saved.get(index);
  if(!a)return {title:'Раунд '+(index+1),status:'unseen',explanation:'В сохранённой попытке нет записи этого раунда.'};
  if(!a.submitted&&!shown.has('football:'+index))return {title:'Раунд '+(index+1),status:'missed',
   explanation:'Время вышло до отправки ответа. Подробности этого раунда не сохранены.'};
  const p=player[q.source], type=types[q.kind];
  const row={title:'Раунд '+(a.index+1)+'. '+type.name,prompt:q.kind==='odd'?oddPrompt(q.league):type.verb,clues:q.clues,
   ok:a.ok, status:!a.submitted?'missed':a.ok?'ok':'wrong', ...(p?.source?{source:p.source}:{})};
  const status=a.submitted?null:'Время вышло до отправки ответа.';
  const leagueName=leagueNames[q.league];
  const withStatus=(details)=>status?status+' '+details:details;
  if(q.kind==='order'){
   const names=p.route.map(x=>clubs[x]).join(' → ');
   return {...row,options:[playerCard(p.id),...q.choices.map(o=>clubCard(o.id))],
    explanation:withStatus('Порядок клубов: '+names+'. В вопросе были только три из них.'),
    player:a.input?.length?a.input.map(clubCard):'Порядок не указан',correct:q.correct.map(clubCard),source:p.historySources[0]??p.source};
  }
  if(q.kind==='match'){
   const pair=(x,i,values)=>({...playerCard(x.id),...clubCard(values?.[i]),label:x.label+' → '+(clubs[values?.[i]]??'не выбрано')});
   return {...row,options:q.choices.map(o=>clubCard(o.id)),
    explanation:withStatus('Это клубы игроков по заявкам Лиги чемпионов 2026/27.'),source:checkedSources.registration,
    player:q.rows.map((x,i)=>pair(x,i,a.input)),correct:q.rows.map((x,i)=>pair(x,i,q.correct))};
  }
  const options=q.opts.map(o=>playerCard(o.id));
  const result={...row,options,player:a.input?playerCard(a.input,true):'Не выбрано',correct:playerCard(q.correct,true)};
  const profile='В заявке ЛЧ 2026/27: '+clubs[p.club]+' · '+nations[p.nation]+' · '+roles[p.role]+' · №'+p.number+'.';
  if(q.kind==='odd'){
   const other=q.opts.filter(x=>x.id!==p.id).map(x=>x.label).join(', ');
   return {...result,explanation:withStatus(other+' — '+leagueName+'. '+p.name+' — '+leagueNames[p.league]+'.')};
  }
  if(q.kind==='transfer'){
   return {...result,correct:[playerCard(p.id),...q.archiveClubIds.map(clubCard)],source:p.historySources[0]??p.source,
    explanation:withStatus(q.archiveClubIds.map(id=>clubs[id]).join(' → ')+'. В карьере были и другие клубы.')};
  }
  const historic=q.pattern==='achievement'||q.pattern==='previous';
  const fact=q.pattern==='achievement'?p.feat+'. ':q.pattern==='previous'?'Ранее: '+p.route.slice(0,-1).map(id=>clubs[id]).join(' → ')+'. ':'';
  return {...result,source:historic?(p.historySources[0]??p.source):p.source,
   explanation:withStatus(fact+(q.kind==='cross'?leagueNames[p.league]+'. ':'')+profile)};
 });
 return {version:1,game:s.trial,football:{correct,total,answered,required:s.required,timedOut:s.result.timedOut===true},
  stats:[{label:'Верных за все раунды',value:correct+' из '+total},
   {label:'Отправлено ответов',value:answered+' из '+total},{label:'Верных от всех раундов',value:pct(correct,total)+'%'}],
  summary:answered?'Верных среди отправленных: '+correct+' из '+answered+'.':'Ответов не отправлено.',
  rows};
}
