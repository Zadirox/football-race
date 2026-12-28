/** Explicitly test-only local fixture; no real FootballRace inventory or user data is touched. */
import { WISH_OPEN_AT,WISH_MIDNIGHT_AT,wishPhase,type WishAdapter,type WishCollection,type WishGift,type WishGiftOverride,type WishLetter,type WishLetterKind,type WishPlayer,type WishProfile,type WishSelection,type WishSlot,type WishView } from './model';
import { assertWriting,assertMidnight,createWishDraw,formWishGift,sealedGift,seededWishRandom,senderId,validateWishLetter,type WishDraw } from './domain';
import { WINTER_ORDINARY_COSMETIC_CATALOG } from '../game/winter-cosmetic-catalog';
import { TACTICAL_ITEM_IDS,TACTICAL_ITEMS } from '../game/tactical-inventory';

// Owner-approved existing club catalogue asset paths and metadata, not production user data.
import catalog from './demo-catalog.json';
export const DEMO_PLAYERS:WishPlayer[]=catalog as WishPlayer[];
export const DEMO_PROFILES:WishProfile[]=[
 {id:'captain',nickname:'Капитан',avatar:'/avatars/players/malber.webp',aura:'Полярное сияние',frame:'Ледяное золото',collections:[],ownedPlayerIds:['arsenal:bukayo-saka'],stats:{players:12,scouting:0,cosmetics:0,catalogSize:491}},
 {id:'comet',nickname:'Комета',avatar:'/avatars/players/klyk.webp',aura:'Звёздный свет',frame:'Сапфир',collections:[],ownedPlayerIds:['manchester-city:erling-haaland'],stats:{players:8,scouting:16,cosmetics:2,catalogSize:491}},
 {id:'north',nickname:'Север',avatar:'/avatars/players/proxy.webp',aura:'Метель',frame:'Зимнее серебро',collections:[],ownedPlayerIds:['real-madrid:kylian-mbappe'],stats:{players:3,scouting:3,cosmetics:15,catalogSize:491}},
 {id:'fire',nickname:'Феникс',avatar:'/avatars/players/dimasik.webp',aura:'Тёплый янтарь',frame:'Рубин',collections:[],ownedPlayerIds:['real-madrid:jude-bellingham'],stats:{players:6,scouting:5,cosmetics:4,catalogSize:491}},
];
const STORAGE_KEY='footballrace.art12.demo.v1';
type Person = { drawn:boolean;letters:{own:WishLetter|null;other:WishLetter|null};receipts:Partial<Record<WishSlot,WishGift>>;forced:Partial<Record<WishSlot,WishGiftOverride>>;revealed:boolean };
type DemoState={version:1;now:number;profileId:string;draw:WishDraw;people:Record<string,Person>};
function initial():DemoState {
 const draw=createWishDraw(DEMO_PROFILES.map(p=>p.id),seededWishRandom('art12-initial-draw'));
 const people=Object.fromEntries(DEMO_PROFILES.map(p=>[p.id,{drawn:false,letters:{own:null,other:null},receipts:{},forced:{},revealed:false} as Person]));
 // Deliberately isolated, prewritten letter for one demo recipient. Other accounts exercise fallback.
 const source=senderId(draw,'captain')!;
 people[source]!.letters.other={category:'jackpot',text:'Пусть этот год принесёт тебе столько ярких побед, сколько искр в новогоднем салюте. Верь в свою команду и никогда не сдавайся!',submitted:true};
 return {version:1,now:WISH_OPEN_AT+12*60*60*1000,profileId:'captain',draw,people};
}
function clone<T>(x:T):T{return JSON.parse(JSON.stringify(x)) as T;}
function publicProfile(p:WishProfile):WishProfile{const {ownedPlayerIds:_,stats:__,...rest}=p;return clone(rest);}
function personProfile(id:string):WishProfile {const p=DEMO_PROFILES.find(p=>p.id===id);if(!p)throw Error('Неизвестный тестовый профиль.');return p;}
export function createDemoWishAdapter(storage?:Pick<Storage,'getItem'|'setItem'>):WishAdapter {
 let state=initial();
 function load(){try{const raw=storage?.getItem(STORAGE_KEY);if(raw){const d=JSON.parse(raw) as DemoState;if(d.version===1&&d.people&&d.draw&&DEMO_PROFILES.some(p=>p.id===d.profileId)&&Number.isFinite(d.now))state=d;}}catch{/* storage unavailable: keep local in-memory fixture */}}
 function persist(){try{storage?.setItem(STORAGE_KEY,JSON.stringify(state));}catch{/* local fallback only */}}
 const getPerson=()=>state.people[state.profileId]!;
 function profile(id=state.profileId):WishProfile {
  const p=clone(personProfile(id));const receipts=Object.values(state.people[id]!.receipts);
  p.ownedPlayerIds=[...new Set([...(p.ownedPlayerIds??[]),...receipts.flatMap(g=>g.rewards.filter(r=>r.kind==='player'||r.kind==='icon').map(r=>r.playerId).filter((x):x is string=>!!x))])];
  p.collections=[...new Set([...(p.collections??[]),...receipts.map(g=>g.collection).filter((x):x is WishCollection=>!!x)])];
  const collection=p.collections.at(-1);if(collection){p.aura=`/art/secret-wish/${collection}-aura.webp`;p.frame=`/art/secret-wish/${collection}-frame.webp`;p.background=`/art/secret-wish/${collection}-profile.webp`;}return p;
 }
 function letterFor(slot:WishSlot):WishLetter|undefined {const l=slot==='own'?getPerson().letters.own:state.people[senderId(state.draw,state.profileId)!]?.letters.other;return l?.submitted?l:undefined;}
 function priorFor(slot:WishSlot){return getPerson().receipts[slot==='own'?'incoming':'own'];}
 function params(slot:WishSlot){const letter=letterFor(slot),forced=getPerson().forced[slot];return {id:`demo-${state.profileId}-${slot}`,slot,letter,forced,fallback:slot==='incoming'&&!letter,profile:profile(),players:DEMO_PLAYERS,prior:priorFor(slot)};}
 function view():WishView {
  const me=getPerson();const phase=wishPhase(state.now);let gifts:WishGift[]=[];
  if(phase==='midnight')gifts=(['own','incoming'] as const).flatMap(slot=>{if(slot==='own'&&!letterFor(slot)&&!me.forced.own&&!me.receipts.own)return [];return [me.receipts[slot]??sealedGift(params(slot))];});
  let receivedLetter:string|undefined;let sender:WishProfile|undefined;
  if(phase==='midnight'&&me.receipts.incoming&&me.revealed){const l=letterFor('incoming');if(l&&!me.receipts.incoming.fallback)receivedLetter=l.text;
    sender=me.receipts.incoming.fallback?{id:'santa',nickname:'Дед Мороз'}:publicProfile(profile(senderId(state.draw,state.profileId)!));}
  return clone({now:state.now,phase,profile:profile(),recipient:me.drawn&&phase!=='closed'?publicProfile(profile(state.draw[state.profileId]!)):null,letters:me.letters,progress:{sent:Object.values(state.people).reduce((n,p)=>n+Number(!!p.letters.own?.submitted)+Number(!!p.letters.other?.submitted),0),total:DEMO_PROFILES.length*2},gifts,receivedLetter,sender,senderRevealed:!!sender,players:DEMO_PLAYERS,enabled:true,demo:true});
 }
 function mutate(fn:()=>void):WishView{load();fn();persist();return view();}
 function resolveDemoItems(gift:WishGift,random:()=>number):WishGift {
  const priorItems=Object.values(getPerson().receipts).flatMap(g=>g.rewards);const takenPlayers=new Set(profile().ownedPlayerIds??[]),takenCosmetics=new Set(priorItems.filter(r=>r.kind==='cosmetic').map(r=>r.itemId));
  // ART-12.2 owner proposal, isolated demo only: two normal, different, unowned cards
  // from one eligible club. Existing server formWishGift/grant paths are untouched.
  if(gift.category==='icons'){
   if(gift.playerId)takenPlayers.add(gift.playerId);
   const byClub=new Map<string,WishPlayer[]>();
   for(const p of DEMO_PLAYERS){if(takenPlayers.has(p.id))continue;const list=byClub.get(p.club)??[];list.push(p);byClub.set(p.club,list);}
   const clubs=[...byClub.values()].filter(list=>list.length>=2);
   if(!clubs.length)throw Error('Нет клуба с двумя доступными футболистами. Подарок сохранён, требуется решение организатора.');
   const selected=[...clubs[Math.floor(random()*clubs.length)]!];
   for(let i=0;i<2;i++){
    const p=selected.splice(Math.floor(random()*selected.length),1)[0]!;
    takenPlayers.add(p.id);
    gift.rewards.push({kind:'player',label:p.name,amount:1,playerId:p.id,itemId:p.id});
   }
   return gift;
  }
  gift.rewards=gift.rewards.flatMap(line=>{
   if(line.kind==='player'){
    const pool=DEMO_PLAYERS.filter(p=>!takenPlayers.has(p.id));if(pool.length<line.amount)throw Error('Недостаточно уникальных футболистов. Требуется решение организатора; подарок сохранён.');
    return Array.from({length:line.amount},()=>{const p=pool.splice(Math.floor(random()*pool.length),1)[0]!;takenPlayers.add(p.id);return {...line,label:p.name,amount:1,playerId:p.id,itemId:p.id}});
   }
   if(line.kind==='cosmetic'){
    const pool=WINTER_ORDINARY_COSMETIC_CATALOG.filter(p=>!takenCosmetics.has(p.id));if(pool.length<line.amount)throw Error('Недостаточно уникальной персонализации. Требуется решение организатора.');
    return Array.from({length:line.amount},()=>{const p=pool.splice(Math.floor(random()*pool.length),1)[0]!;takenCosmetics.add(p.id);return {...line,label:p.nameRu,amount:1,itemId:p.id}});
   }
   if(line.kind==='tactical')return Array.from({length:line.amount},()=>{const id=TACTICAL_ITEM_IDS[Math.floor(random()*TACTICAL_ITEM_IDS.length)]!;return {...line,label:TACTICAL_ITEMS[id].label,amount:1,itemId:id}});
   return [line];
  });return gift;
 }
 load();persist();
 return {profiles:clone(DEMO_PROFILES),read:()=>{load();return view();},draw:()=>mutate(()=>{if(wishPhase(state.now)==='closed')throw Error('Почта ещё закрыта.');getPerson().drawn=true;}),
  save:(kind:WishLetterKind,letter:WishLetter)=>mutate(()=>{assertWriting(state.now);if(!['own','other'].includes(kind))throw Error('Неизвестное письмо.');if(kind==='other'&&!getPerson().drawn)throw Error('Сначала узнай тайного адресата.');const validated=validateWishLetter(letter,DEMO_PLAYERS);if(getPerson().letters[kind]?.submitted&&!validated.submitted)throw Error('Отправленное письмо остаётся в силе. Изменения нужно подтвердить повторной отправкой.');getPerson().letters[kind]=validated;}),
  claim:(slot:WishSlot,selection?:WishSelection)=>mutate(()=>{assertMidnight(state.now);if(!['own','incoming'].includes(slot))throw Error('Неизвестный подарок.');const me=getPerson();if(me.receipts[slot])return;if(slot==='own'&&!letterFor(slot)&&!me.forced.own)throw Error('Собственное письмо не было отправлено.');const random=seededWishRandom(`art12:${state.profileId}:${slot}`);const gift=formWishGift({...params(slot),selection,random});me.receipts[slot]=resolveDemoItems(gift,random);}),
  reveal:()=>mutate(()=>{assertMidnight(state.now);if(!getPerson().receipts.incoming)throw Error('Сначала открой чужой подарок.');getPerson().revealed=true;}),
  setTime:(ms:number)=>mutate(()=>{if(!Number.isFinite(ms))throw Error('Некорректное тестовое время.');state.now=ms;}),
  reset:()=>{state=initial();persist();return view();},
  switchProfile:(id:string)=>mutate(()=>{personProfile(id);state.profileId=id;}),
  forceGift:(slot:WishSlot,override:WishGiftOverride)=>mutate(()=>{if(!['own','incoming'].includes(slot))throw Error('Неизвестный подарок.');if(!['icons','jackpot','gold','collection','miracle'].includes(override.category))throw Error('Неизвестная категория.');const me=getPerson();delete me.receipts[slot];me.forced[slot]=clone(override);if(slot==='incoming')me.revealed=false;state.now=Math.max(state.now,WISH_MIDNIGHT_AT);}),
 };
}
