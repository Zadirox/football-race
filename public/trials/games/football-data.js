/** Historical demo bank. Positive first-team appearances; lists are selected milestones, not complete careers. */
export const BANK_VERSION='demo-archive-1';
export const VERIFIED_ON='2026-12-10';
export const nations={FRA:'Франция',ESP:'Испания',BRA:'Бразилия',ENG:'Англия',NED:'Нидерланды',SWE:'Швеция',CIV:'Кот-д’Ивуар'};
export const roles={f:'Нападающий',m:'Полузащитник'};
export const clubs={
 mon:'Монако',juv:'Ювентус',ars:'Арсенал',bar:'Барселона',nyrb:'Нью-Йорк Ред Буллз',
 mal:'Мальмё',aja:'Аякс',int:'Интер',mil:'Милан',psg:'ПСЖ',mun:'Манчестер Юнайтед',
 can:'Канн',mci:'Манчестер Сити',rma:'Реал Мадрид',lag:'Лос-Анджелес Гэлакси',
 lm:'Ле-Ман',gui:'Генгам',om:'Марсель',che:'Челси',gal:'Галатасарай',
 atm:'Атлетико Мадрид',liv:'Ливерпуль',sag:'Саган Тосу',gij:'Спортинг Хихон',
 zar:'Сарагоса',val:'Валенсия',nyc:'Нью-Йорк Сити',kob:'Виссел Кобе',
 rso:'Реал Сосьедад',eib:'Эйбар',bay:'Бавария',whu:'Вест Хэм',gre:'Гремио',sao:'Сан-Паулу',
};
const u='https://www.uefa.com';
const record=(id,name,nation,role,route,feat,wc,sources)=>Object.freeze({id,name,nation,role,route:Object.freeze(route.split(' ')),feat,wc,sources:Object.freeze(sources)});
export const players=Object.freeze([
 record('henry','Тьерри Анри','FRA','f','mon juv ars bar nyrb','Лига чемпионов 2008/09 с «Барселоной»',1998,[u+'/uefachampionsleague/news/024f-0e998b5a66c9-a7c946554f99-1000--champions-league-100-club-thierry-henry/','https://www.newyorkredbulls.com/news/thierry-henry-announces-retirement-after-20-year-career']),
 record('ibra','Златан Ибрагимович','SWE','f','mal aja juv int bar mil psg mun lag','Лига Европы 2016/17 с «Манчестер Юнайтед»',null,[u+'/uefachampionsleague/news/0294-1c8717433b49-dd570329dcf6-1000--zlatan-ibrahimovic-on-retirement-and-his-new-role-at-milan/',u+'/uefachampionsleague/news/0243-0e9cc1741b4d-5815b8d9397c-1000--former-champions-league-players-in-mls-2018/',u+'/uefachampionsleague/news/01e8-0e754b7feaf9-ce2f0c156e0b-1000--ibrahimovic-moves-to-milan-on-loan/']),
 record('vieira','Патрик Виера','FRA','m','can mil ars juv int mci','В составе Франции на победном Евро-2000',1998,[u+'/uefachampionsleague/news/025a-0ea66943ee3a-10b68b03a825-1000--vieira-retires-for-city-role/']),
 record('beckham','Дэвид Бекхэм','ENG','m','mun rma lag mil psg','Лига чемпионов 1998/99 с «Манчестер Юнайтед»',null,[u+'/news/0209-0e84c7bce774-e7d512c9070e-1000--beckham-calls-time-on-professional-career/']),
 record('drogba','Дидье Дрогба','CIV','f','lm gui om che gal','Лига чемпионов 2011/12 с «Челси»',null,[u+'/news-media/news/0262-1081ee024b0f-3c964d68a990-1000--drogba-i-m-really-proud/',u+'/uefachampionsleague/news/0261-107d82d75d76-8f0e9280f586-1000/']),
 record('torres','Фернандо Торрес','ESP','f','atm liv che mil sag','Чемпион Европы в 2008 и 2012 годах',2010,['https://www.liverpoolfc.com/news/first-team/361936-fernando-torres-final-game-retirement']),
 record('villa','Давид Вилья','ESP','f','gij zar val bar atm nyc kob','Лучший бомбардир Евро-2008',2010,['https://players.fcbarcelona.com/en/player/931-villa-david-villa-sanchez','https://www.fcbarcelona.com/en/news/1494362/david-villa-announces-retirement']),
 record('alonso','Хаби Алонсо','ESP','m','rso eib liv rma bay','Лига чемпионов с «Ливерпулем» и «Реалом»',2010,[u+'/uefachampionsleague/news/025a-0ea6b5d9fdce-e89ab906762d-1000--xabi-alonso-to-retire-a-stellar-career-in-quotes/']),
 record('bergkamp','Деннис Бергкамп','NED','f','aja int ars','Кубок УЕФА с «Аяксом» и «Интером»',null,[u+'/news-media/news/025e-0f908d4a501d-2e4d0fd53897-1000--bergkamp-strikes-new-deal/','https://www.premierleague.com/en/news/2147141']),
 record('lampard','Фрэнк Лэмпард','ENG','m','whu che mci nyc','Три титула АПЛ с «Челси»',null,['https://www.premierleague.com/en/events/hall-of-fame/inductees/frank-lampard','https://inside.fifa.com/en/news/former-three-lions-midfielder-lampard-announces-retirement-2866027','https://www.newyorkcityfc.com/news/frank-lampard-retires-soccer']),
 record('ronaldinho','Роналдиньо','BRA','m','gre psg bar mil','Лига чемпионов 2005/06 с «Барселоной»',2002,[u+'/uefachampionsleague/news/01cf-0e6f7ab67f0e-356a193e314b-1000--ronaldinho-to-make-milan-move/','https://de.uefa.com/news-media/news/01cf-0e6f7a1458f2-c591a44b4780-1000--ronaldinho-geht-zu-milan/']),
 record('kaka','Кака','BRA','m','sao mil rma','Лига чемпионов 2006/07 с «Миланом»',2002,[u+'/news/01da-0e724730bdd7-0e0f6ea17ec5-1000--kaka-ready-for-madrid-challenge/']),
]);
export const player=Object.freeze(Object.fromEntries(players.map(p=>[p.id,p])));
export const worldCupSource='https://www.fifa.com/en/tournaments/mens/worldcup/articles/world-cup-champions-1982-2026-italy-argentina-germany-brazil-france-spain';
