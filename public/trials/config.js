export const VERSION='eight-trials/2.2.0';
export const IDS=Object.freeze(['grinch','snowman','gift','fan','passenger','magic','chimneySanta','manholeUltra']);
export const TIMINGS=Object.freeze({
 countdown:3000, cooldown:14400000, maxGame:240000,
 grinch:Object.freeze({study:18000,answer:15000,rounds:3}),
 snowman:Object.freeze({round:35000,hits:24,strikes:3}),
 gift:Object.freeze({round:120000,grabs:7,targets:5}),
 fan:Object.freeze({round:15000,brief:2400,rounds:5,required:4}),
 passenger:Object.freeze({round:120000,required:12,maxErrors:4}),
 magic:Object.freeze({symbol:1500,visible:1200,gap:300,prepare:2000,lengths:Object.freeze([4,6,8]),answerBase:5000,answerPerSymbol:3000}),
 chimneySanta:Object.freeze({round:120000,advancedRate:.45}),
 manholeUltra:Object.freeze({round:15000,order:20000,match:25000,brief:2400,rounds:5,required:5}),
});
export const DIFFICULTIES=Object.freeze({
 light:Object.freeze({label:'Мягкая',time:1.26}),
 standard:Object.freeze({label:'Стандарт',time:1}),
 expert:Object.freeze({label:'Эксперт',time:.82}),
});
export const TIERS=Object.freeze([{n:2,label:'Бронза',color:'#f0ab77'},{n:4,label:'Серебро',color:'#d2e6f9'},{n:6,label:'Золото',color:'#ffdf9a'},{n:8,label:'Бриллиант',color:'#81faff'}]);
const item=(chapter,title,type,sigil,color,dark,instruction,goal,details)=>({chapter,title,type,sigil,color,dark,desc:instruction,rules:details,instruction,goal});
export const META=Object.freeze({
 grinch:item('01','Украденное Рождество','Внимательность','detect','#c4f792','#0b281c','Запомни, что лежит на столе. Потом ответь на три вопроса.','Ответь правильно на все три.',['Над столом увидишь, какие предметы посчитать и что запомнить рядом с золотым подарком.','18 секунд, чтобы рассмотреть стол, и 15 секунд на каждый ответ.']),
 snowman:item('02','Снежная перестрелка','Реакция','snow','#8be7ff','#102e55','Бросай снежки в снеговиков и уходи с полосы перед ответным ударом.','Попади 24 раза за 35 секунд и продержись до конца. Третье попадание по тебе завершит игру.',['Нажми на снеговика, чтобы бросить снежок. Можно пользоваться цифрами 1–4.','Как только полоса загорится, уйди с неё: нажми другую полосу или стрелку.']),
 gift:item('03','Ебучий автомат','Аркада','claw','#ffda91','#321d2d','Достань игрушки с витрины целей. Сначала убери те, что мешают.','Пять целей · семь захватов · две минуты.',['Двигай клешню мышью, стрелками или WASD. На телефоне нажимай на площадку или используй экранные стрелки.','«Сбоку» или V покажет глубину. Нажми «Схватить» или пробел.']),
 fan:item('04','Футбольный гений','Эрудиция','ball','#abf592','#153429','Угадай футболиста по подсказкам.','Ответь правильно минимум 4 раза из 5.',['Выбери одну карточку за 15 секунд.','Вопросы основаны на заявках УЕФА за сезон 2026/27, а не на текущих трансферах.']),
 passenger:item('05','Санта устроился на Wildberries','Сортировка на скорость','parcel','#f6aaf0','#2b1844','Собирай заказы, пока товары едут по конвейеру. Не перепутай коробки и не отправляй брак.','Отправь 12 заказов за 120 секунд. Пятая ошибка завершит смену.',['Выбери товар и нажми нужную коробку или перетащи его. Готовую коробку надо отправить.','Повреждённое отправляй в брак, ненужное — в возврат. Следи за срочными заказами.']),
 magic:item('06','Сердце города','Память','rune','#d5a5ff','#231743','Запомни, как загораются знаки, и нажми их в том же порядке.','Повтори три цепочки без ошибок: 4, 6 и 8 знаков.',['Смотри, какой артефакт загорается. Звук помогает, но не обязателен.','Нажимай знаки или клавиши 1–6. Знаки различаются и цветом, и формой.']),
 chimneySanta:item('07','Спасательная операция','Пространственная логика','chimney','#ffb18d','#47231d','Передвигай предметы и освободи путь Санте.','Выведи Санту за 120 секунд.',['Предмет двигается только вдоль своей стрелки. Когда проход свободен, выбери Санту и подними его к выходу.','Ход можно отменить.']),
 manholeUltra:item('08','Подземный ультрас','Экспертная эрудиция','ultra','#f1b1ff','#301a42','Угадай игроков, расставь клубы по порядку и собери пары «игрок — клуб».','Нужно решить все пять заданий.',['15 секунд на выбор игрока, 20 на порядок клубов и 25 на пары.','Сначала прочитай короткую инструкцию. Таймер начнётся, когда появится сам вопрос.']),
});
export function modeConfig(mode='standard',id){
 const picked=DIFFICULTIES[mode]??DIFFICULTIES.standard;
 return Object.freeze({...TIMINGS[id],...picked,mode:DIFFICULTIES[mode]?mode:'standard'});
}
