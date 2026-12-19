import { META, IDS } from './config.js';
const geom={
 claw:'<path d="M12 2v3m-4 0h8v4H8zM9 9l-5 5 3 6m8-11 5 5-3 6m-5-11v8l-1 4"/>',
 parcel:'<path d="M3 8l9-5 9 5v10l-9 4-9-4V8Zm0 0 9 5 9-5m-9 5v9M7.5 5.5l9 5V15"/>',
 detect:'<circle cx="10.5" cy="10" r="5.6"/><path d="m15 14 5.3 5.2M8 10h5m-2.5-2.5v5"/>',
 snow:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M8.8 4.5 12 7l3.2-2.5m-6.4 15L12 17l3.2 2.5M4.6 10l4-.2-.9-3.8m8.6 12 .9-3.8 4 .2M4.6 14l4 .2-.9 3.8m8.6-12 .9 3.8 4-.2"/>',
 gift:'<rect x="3" y="9" width="18" height="4" rx="1"/><path d="M5 13v8h14v-8M12 9v12m0-12C5 9 5 3 8 3c2 0 4 2.5 4 6Zm0 0c7 0 7-6 4-6-2 0-4 2.5-4 6Z"/>',
 ball:'<circle cx="12" cy="12" r="9"/><path d="m12 7 4.7 3.5-1.8 5.2H9.1l-1.8-5.2L12 7Zm0 0V3m4.7 7.5 4.2-1.3m-6 6.5 2.4 3.5m-8.2-3.5-2.4 3.5m.6-8.7L3 9.2"/>',
 rail:'<rect x="5" y="3" width="14" height="14" rx="4"/><path d="M6 9h12M9 17l-3 5m9-5 3 5M8 13h.1m7.9 0h.1M7.5 20h9"/>',
 rune:'<path d="M12 2 4 11l8 11 8-11-8-9Zm0 0v20M4 11h16m-8-4 4 4-4 5-4-5 4-4Z"/>',
 chimney:'<path d="M4 21h16V8H4v13Zm-1-17h18v4H3V4Zm1 9h16M4 17h16m-8-9v5m-4 0v4m9-4v4m-5 0v4"/>',
 ultra:'<path d="M12 2c2 2 5 4 8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6c3 0 6-2 8-4Z"/><path d="m12 7 1.4 3 3.2.4-2.3 2.3.6 3.3-2.9-1.6-2.9 1.6.6-3.3-2.3-2.3 3.2-.4L12 7Z"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
 arrow:'<path d="M3 12h17m-6.5-6.5L20 12l-6.5 6.5"/>',
 sound:'<path d="M3 9h4l5-4v14l-5-4H3zm12-1.5a6 6 0 0 1 0 9m2.8-12a10 10 0 0 1 0 15"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3zm12 0 6 6m0-6-6 6"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 close:'<path d="m5 5 14 14m0-14L5 19"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.1"/>',
 crown:'<path d="m4 8 4 4 4-7 4 7 4-4-2 11H6L4 8Zm2 11h12"/>',
};
export const icon=(name,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${geom[name]??geom.lock}</svg>`;
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const chaosCover={gift:'claw-cover',passenger:'warehouse-cover'};
const plates69={passenger:'warehouse',manholeUltra:'ultra',magic:'magic'};
const plates692={grinch:'investigation',gift:'claw',fan:'fan',snowman:'snowman',chimneySanta:'santa'};
export const art69=(id,small=false)=>{
 const base=plates692[id]?'v692':plates69[id]?'v69':null;
 const plate=plates692[id]??plates69[id];
 return base?new URL('./assets/art/'+base+'/'+plate+(small?'-sm':'')+'.webp',import.meta.url).href:null;
};
export const asset=(id,small=false)=>art69(id,small)??new URL(chaosCover[id]?'./assets/chaos/'+chaosCover[id]+'.svg':'./assets/art/'+id+(small?'-sm':'')+'.webp',import.meta.url).href;
export const theme=id=>`--accent:${META[id].color};--scene:${META[id].dark}`;
export const fullStyle=(id)=>`background-image:url(&quot;${esc(asset(id))}&quot;)`;
export const statusLabel={unseen:'Не обнаружена',available:'Испытание доступно',active:'Попытка идёт',cooldown:'На перезарядке',revealed:'Тайна раскрыта'};
export const numeral=i=>['I','II','III','IV','V','VI','VII','VIII'][i-1]??'';
export const resHero=(id,r,collection)=>{const a=META[id];return `<div class="result-art" style="${fullStyle(id)}"></div><div class="result-inner">
 <div class="result-medal ${r.won?'victory':''}"><span></span>${icon(r.won?a.sigil:'lock',50)}</div>
 <div class="eyebrow">${collection?'КОЛЛЕКЦИОННАЯ КАРТОЧКА':r.demoForced?'ОТЛАДОЧНЫЙ РЕЗУЛЬТАТ':a.type}</div>
 <h2 id="modal-title">${r.won?'Тайна раскрыта':'Испытание провалено'}</h2><p class="result-trial">${a.title}</p>
 <p class="result-reason">${esc(r.reason)}</p><div class="score-pill">${esc(r.score)}</div>
 ${r.won?`<div class="claim-row">${icon('check',18)}<span>Карточка открыта</span><strong>${r.progress}/8</strong></div>`:''}
 ${r.tier&&!collection?`<div class="result-tier"><span>${icon('crown',20)} Охотник за секретами</span><b>${esc(r.tier)}</b></div>`:''}
 </div>`;};
