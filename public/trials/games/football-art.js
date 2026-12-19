import {nations} from './football-data.js';
import {player} from './football-2026.js';
import {curatedStars} from './football-stars-v52.js';
import {currentPortraits} from './football-portrait-index.js';
export const hasCurrentPortrait=id=>Object.hasOwn(curatedStars,id)&&Object.hasOwn(currentPortraits,id);
const art=f=>new URL('../assets/game/football/'+f,import.meta.url).href;
export const portrait=id=>{
 if(!hasCurrentPortrait(id))throw Error('Missing curated portrait: '+id);
 return art(currentPortraits[id]);
};
export const flag=nation=>art('flag-'+nation.toLowerCase()+'.webp');
export const backdrop=id=>id==='fan'?new URL('../assets/art/v692/fan.webp',import.meta.url).href:art('bunker.webp');
const preferred=['uefa-50051-10','uefa-50037-9','uefa-52280-7','uefa-52919-9'];
export const tutorialIds=Object.freeze([...new Set([...preferred,...Object.keys(curatedStars).filter(x=>curatedStars[x]!=='B')])].filter(hasCurrentPortrait).slice(0,4));
export const assetsFor=id=>[backdrop(id),...tutorialIds.map(portrait),...Object.keys(nations).map(flag)];
export const photosCredit=new URL('../assets/game/football/credits.html',import.meta.url).href;
export function roundPortraits(q){
 return q?[...new Set([q.kind==='order'?q.source:null,...(q.opts??[]).map(x=>x.id),...(q.rows??[]).map(x=>x.id)].filter(Boolean))].map(portrait):[];
}
const decoded=new Map();
export function preloadFootball(s,{all=false}={}){
 if(typeof Image!=='function'||!s?.questions)return Promise.resolve();
 const rounds=all?s.questions:s.questions.slice(s.index,s.index+2);
 return Promise.all([...new Set(rounds.flatMap(roundPortraits))].map(url=>{
  if(decoded.has(url)){const item=decoded.get(url);decoded.delete(url);decoded.set(url,item);return item.then(()=>undefined);}
  const img=new Image();
  img.decoding='async';img.src=url;
  const task=img.decode().then(()=>img,err=>{decoded.delete(url);throw err;});
  decoded.set(url,task);
  while(decoded.size>24)decoded.delete(decoded.keys().next().value);
  return task.then(()=>undefined);
 }));
}
