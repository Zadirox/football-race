/** V6.8 presentation copy only. No seeds, timers, scoring or persistence are changed here. */
import { modeConfig } from './config.js';

const card = (x) => Object.freeze(x);
export const copy68 = Object.freeze({
  grinch: card({
    caption: 'Досье о пропавших подарках',
    teaser: 'Гринча опередили. Подозреваемый с мешком пока на созвоне.',
    rule: 'Запомни улики на столе. Когда стол исчезнет, ответь на вопросы.',
    tip: 'Читай подсказки над столом: они скажут, куда смотреть.',
    start: 'Открыть дело',
    count: 'Смотри внимательно',
    win: 'Дело раскрыто',
    lose: 'Следствие зашло в тупик',
    review: 'Улики и ответы',
  }),
  snowman: card({
    caption: 'Снежный патруль',
    teaser: 'Документы не проверяют. Сразу кидаются снежками.',
    rule: 'Попадай по снеговикам. Перед ответным броском меняй полосу.',
    tip: 'Загорелась твоя полоса? Сразу уходи на соседнюю.',
    start: 'На арену',
    count: 'К бою!',
    win: 'Снеговики повержены',
    lose: 'Арена за снеговиками',
    review: 'Точность и попадания по тебе',
  }),
  gift: card({
    caption: 'Автомат с характером',
    teaser: 'За стеклом золотая утка, пельмени и хрен знает что ещё.',
    rule: 'Достань игрушки из списка. Завалена цель? Сними то, что сверху.',
    tip: 'Переключись на вид сбоку, чтобы точно навести клешню.',
    start: 'К автомату',
    count: 'Клешня готова',
    win: 'Автомат повержен',
    lose: 'Ебучий автомат',
    review: 'Цели и история захватов',
  }),
  fan: card({
    caption: 'Прямой эфир с трибуны',
    teaser: 'На стадионе каждый второй умнее тренера. Сейчас проверим.',
    rule: 'Угадай футболиста по клубу, стране, позиции и другим подсказкам.',
    tip: 'Сверяй все подсказки. Вопросы по заявкам УЕФА сезона 2026/27.',
    start: 'Выйти на поле',
    count: 'Первый вопрос!',
    win: 'Футбол ты действительно смотришь',
    lose: 'Сегодня не твой матч',
    review: 'Вопросы, ответы и футбольные факты',
  }),
  passenger: card({
    caption: 'Ночная смена · Северный хаб',
    teaser: 'Незнакомец обещал подработку. С Новым годом. Вот тебе смена.',
    rule: 'Разложи товары по заказам и отправь готовые коробки вовремя.',
    tip: 'Повреждённое — в брак, ненужное — в возврат. Следи за срочными.',
    start: 'Встать за конвейер',
    count: 'Смена начинается',
    win: 'План выполнен',
    lose: 'Смену ты не пережил',
    review: 'Отправки, пропуски и ошибки сортировки',
  }),
  magic: card({
    caption: 'Механизм под площадью',
    teaser: 'Под площадью спрятали механизм, который зажигает весь город.',
    rule: 'Запомни порядок вспышек. Когда показ закончится, повтори его.',
    tip: 'Следи за формой знаков. Звук помогает, но он не нужен.',
    start: 'Запустить механизм',
    count: 'Первый знак',
    win: 'Сердце города пробудилось',
    lose: 'Механизм погас',
    review: 'Что ты нажал и где сбился',
  }),
  chimneySanta: card({
    caption: 'Ошибка доставки',
    teaser: 'Санта полез не в тот дымоход. Подарки застряли вместе с ним.',
    rule: 'Раздвинь препятствия. Выбери Санту и выведи его через дымоход.',
    tip: 'Зажми предмет и потяни вдоль стрелки. Можно отменить ход.',
    start: 'Лезть в дымоход',
    count: 'Вытащи Санту!',
    win: 'Санта спасён',
    lose: 'Доставка задерживается',
    review: 'Твои ходы и путь к выходу',
  }),
  manholeUltra: card({
    caption: 'Закрытый сектор · Минус первый',
    teaser: 'Футболка любимой команды не пропуск. Докажи, что ты свой.',
    rule: 'Угадывай игроков, связывай их с клубами и восстанавливай карьеру по порядку.',
    tip: 'Сначала прочитай тип задания. Таймер пойдёт, когда появится вопрос.',
    start: 'Войти в сектор',
    count: 'Докажи, что ты свой',
    win: 'Добро пожаловать в клуб',
    lose: 'Сегодня без фан-сектора',
    review: 'Раунды, верные варианты и объяснения',
  }),
});

const secs = (ms) => new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2}).format(ms / 1000) + '\u00a0с';
const scaled = (ms, pace) => Math.round(ms * pace);
const rule = {
  grinch: c => `Верных ответов: ${c.rounds} из ${c.rounds}.`,
  snowman: c => `Попаданий: ${c.hits}. Продержись ${secs(c.round)}. Допустимо попаданий по тебе: ${c.strikes - 1}.`,
  gift: c => `Целей: ${c.targets} · захватов: ${c.grabs} · ${secs(scaled(c.round,c.time))}.`,
  fan: c => `Верных ответов: минимум ${c.required} из ${c.rounds}.`,
  passenger: c => `План: ${c.required} заказов за ${secs(scaled(c.round,c.time))}. Допустимо ошибок: ${c.maxErrors}.`,
  magic: c => `Длины цепочек: ${c.lengths.join(' → ')}. Повтори все без ошибок.`,
  chimneySanta: c => `Освободи Санту за ${secs(scaled(c.round,c.time))}.`,
  manholeUltra: c => `Решённых заданий: ${c.required} из ${c.rounds}.`,
};
const timings = {
  grinch: c => `${secs(scaled(c.study,c.time))} на осмотр · ${secs(scaled(c.answer,c.time))} на ответ.`,
  fan: c => `${secs(scaled(c.round,c.time))} на ответ.`,
  manholeUltra: c => `${secs(scaled(c.round,c.time))} на выбор · ${secs(scaled(c.order,c.time))} на порядок · ${secs(scaled(c.match,c.time))} на пары.`,
};
/** Mode is a difficulty key from config; snow's engine takes the configured round unscaled. */
export function goal68(id, mode='standard') {
  return Object.hasOwn(rule,id) ? rule[id](modeConfig(mode,id)) : '';
}
export function timing68(id, mode='standard') {
  return Object.hasOwn(timings,id) ? timings[id](modeConfig(mode,id)) : '';
}

export const phaseCopy68 = Object.freeze({
  tutorial: 'Попробовать управление',
  skip: 'Пропустить обучение',
  training: 'Без таймера. Тренировка не тратит попытку.',
  trained: 'Управление освоено. Можно начинать.',
  countdown: 'До старта',
  loading: 'Готовим площадку',
  loadingStatus: 'Загружаем арену и управление…',
  cooldown: 'Следующая попытка через',
  result: 'Подвести итог',
  won: 'Тайна раскрыта',
  lost: 'Попытка закончилась',
  review: 'Разбор испытания',
  savedReview: 'Разбор попытки',
  return: 'Вернуться на карту',
  equip: 'Экипировать ауру',
});
export const reviewLabels68 = Object.freeze({
  player: 'Ты выбрал',
  correct: 'Нужно было выбрать',
  variants: 'Все варианты раунда',
  clue: 'Подсказка раунда',
  source: 'На чём основан ответ',
  playerSequence: 'Ты нажал',
  correctSequence: 'Правильный порядок',
  noAnswer: 'Без ответа',
  accuracy: 'Точность ответа',
  rounds: 'Раунды',
  shipped: 'Куда отправил',
  destination: 'Куда нужно было',
});
export const footballPrompts68 = Object.freeze({
  profile: card({ name:'Кто на табло?', verb:'Сверь подсказки и выбери игрока.' }),
  order: card({ name:'Как шла карьера?', verb:'Нажимай клубы от первого к последнему.' }),
  odd: card({ name:'Найди лишнего', verb:'У троих общий чемпионат. Выбери того, кто играет в другом.' }),
  match: card({ name:'Кто где играет?', verb:'Соедини каждого футболиста с его клубом.' }),
  transfer: card({ name:'Чей маршрут?', verb:'Угадай игрока по трём клубам.' }),
  cross: card({ name:'Кому выдать пропуск?', verb:'Выбери футболиста, который подходит под все подсказки.' }),
});
