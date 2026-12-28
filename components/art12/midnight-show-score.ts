/** ART-12.7 — режиссура под тот же оригинальный 120-секундный отрезок 134 BPM. */
export const SHOW_DURATION_MS=120_000;
export const REDUCED_SHOW_DURATION_MS=6500;
export const SHOW_ACTS=[
 {at:0,tag:'01 · НОЧНОЙ РЕЙС',title:'Новогодний экспресс',caption:'Зимняя столица просыпается',focus:.32,zoom:1.55,panX:18,panY:10},
 {at:16,tag:'02 · ВОЛШЕБСТВО',title:'Зажигаем главную ёлку',caption:'Пусть свет пройдёт по всему городу',focus:.51,zoom:1.48,panX:0,panY:2},
 {at:36,tag:'03 · FOOTBALLRACE',title:'Стадион встречает 2027',caption:'Новый год. Новые победы.',focus:.75,zoom:1.82,panX:-31,panY:13},
 {at:64,tag:'04 · НОЧЬ ЧУДЕС',title:'Санта уже в пути',caption:'Праздничные огни над зимней столицей',focus:.5,zoom:1.10,panX:0,panY:0},
 {at:91,tag:'05 · ГРАНД-ФИНАЛ',title:'2027',caption:'Весь город празднует!',focus:.5,zoom:1.06,panX:0,panY:0},
 {at:113,tag:'FOOTBALLRACE',title:'С Новым 2027 годом!',caption:'До встречи на поле!',focus:.5,zoom:1.02,panX:0,panY:0},
] as const;
export function showActAt(seconds:number){return [...SHOW_ACTS].reverse().find(a=>seconds>=a.at)??SHOW_ACTS[0];}
export function eligibleNewYearShow(serverNow:number|null|undefined,midnight:number){return typeof serverNow==='number'&&Number.isFinite(serverNow)&&serverNow>=midnight;}
export function showStorageKey(scope:string){return `footballrace:art12-city-show:${encodeURIComponent(scope)}:2027`;}
export const SHOW_SFX_ONSETS=[16.642,20.234,29.633,36.587,43.960,54.706,64.553,74.401,85.146,91.861,98.586,105.740,108.424] as const;
export const RESIDENT_GREETING=[
 {from:74,to:79,name:'Серж',text:'Новый год доставлен. Без возвратов!',portrait:'/art/secret-wish/show-127/serge.webp'},
 {from:80,to:85,name:'Малдер',text:'Пусть удача не знает офсайда.',portrait:'/art/secret-wish/show-127/malder.webp'},
 {from:86,to:91,name:'Кубыч',text:'С Новым годом, кубокрут!',portrait:'/art/secret-wish/show-127/kubych.webp'},
] as const;
export function residentAt(second:number){return RESIDENT_GREETING.find(r=>second>=r.from&&second<r.to);}
export function personalizedGreeting(nickname?:string|null){const name=nickname?.trim();return name?`С Новым годом, ${Array.from(name).slice(0,40).join('')}!`:'С Новым 2027 годом!';}
