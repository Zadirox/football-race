const pause = (line) => {
    const syllables = (line.match(/[аеёиоуыэюя]/gi) ?? []).length;
    const holds = (line.match(/\.\.\.|…|[?!]/g) ?? []).length;
    return Math.max(1.38, .66 + syllables * .203 + holds * .15);
};
const beat = (at, actor, motion, prop) => {
    const [action, sound] = motion.split('/');
    return { at: Number(at.toFixed(2)), actor, action: action, ...(sound ? { sound } : {}), ...(prop ? { prop } : {}) };
};
const speak = (at, [actor, voice, motion, text, prop]) => ({
    ...beat(at, actor, motion, prop ?? undefined), voice, text, delivery: 'speech'
});
const solo = (title, line, lead) => {
    const at = lead ? (lead[2] === 'guitar' ? 1.38 : lead[2] === 'dumbbell' ? 1.10 : 1.04) : .46;
    const voiceBeat = speak(at, lead ? [line[0], line[1], line[2].split('/')[0], line[3], line[4]] : line);
    return { id: line[1], title, kind: 'individual', cast: [line[0]], duration: Number((at + pause(line[3]) + .65).toFixed(2)), beats: [
            ...(lead ? [beat(.26, ...lead)] : []), voiceBeat
        ] };
};
const scene = (id, title, lines, cues) => {
    const cast = [...new Set([...lines.map(x => x[0]), ...cues.map(x => x[1])])];
    const beats = [];
    let at = .4;
    for (let i = 0; i <= lines.length; i++) {
        const line = lines[i];
        for (const [index, actor, action, prop] of cues) {
            if (i !== index)
                continue;
            beats.push(beat(at, actor, action, prop));
            at += prop === 'guitar' ? 1.43 : prop === 'phone-ring' ? 1.01 : prop === 'dumbbell' ? 1.17 : prop === 'reaction-pause' ? .79 : .47;
        }
        if (!line)
            break;
        beats.push(speak(at, line));
        at += pause(line[3]) + ((i === lines.length - 2) ? .22 : 0);
    }
    return { id, title, kind: 'shared', cast, duration: Number((at + .62).toFixed(2)), beats };
};
export const friendsV51Solos = [
    solo("Десять голов", ["malder", "v51-solo-malder-01", "Gesture/rank", "Десять голов в Rematch. Бля, я даже размяться не успел", "rematch-score"], undefined),
    solo("Великая держава", ["malder", "v51-solo-malder-02", "Point/tablet", "Кабо-Верде — великая футбольная держава. Без рофлов", "cape-verde-shirt"], undefined),
    solo("Запасная футболка", ["malder", "v51-solo-malder-03", "Nod", "Две футболки порвал. Третья лежит на следующий чемпионат мира", "cape-verde-shirt"], undefined),
    solo("Две минуты", ["malder", "v51-solo-malder-04", "Gesture", "Блять, я вам буквально за две минуты объясню", null], undefined),
    solo("Без вариантов", ["malder", "v51-solo-malder-05", "Point", "Вы можете со мной не соглашаться. Просто тогда вы неправы", null], undefined),
    solo("Обычный уровень", ["malder", "v51-solo-malder-06", "Gesture", "Я не потею. Это мой обычный уровень игры", null], undefined),
    solo("Макро", ["malder", "v51-solo-malder-07", "Point/tablet", "Какой нахуй дисбаланс? Ты просто не понимаешь макро", null], undefined),
    solo("Нашёл Гилтикус", ["malder", "v51-solo-malder-08", "Point", "Я Гилтикус нашёл. А ты даже кнопку парирования найти не можешь", "open-tablet"], undefined),
    solo("Песня про билд", ["malder", "v51-solo-malder-09", "Strum/guitar", "Щас сыграю вам песню. Называется: почему ваш билд — говно", null], ["malder", "Strum/guitar", "guitar"]),
    solo("Это только вступление", ["malder", "v51-solo-malder-10", "Gesture", "Так, подожди, я ещё даже не начал объяснять", null], undefined),
    solo("Приветствие", ["klyk", "v51-solo-klyk-01", "Gesture", "Сын шлюхи, здорово!", null], undefined),
    solo("Малышка на линии", ["klyk", "v51-solo-klyk-02", "Phone/phone", "Ща я с малышкой на телефоне", null], ["klyk", "Phone/phone", "phone-ring"]),
    solo("До утра", ["klyk", "v51-solo-klyk-03", "Gesture", "Мужики, сегодня точно с вами до утра", null], undefined),
    solo("По показаниям", ["klyk", "v51-solo-klyk-04", "Phone/mute", "По медицинским показаниям мне пора выйти из Discord", "mute-icon"], undefined),
    solo("Диагноз для пати", ["klyk", "v51-solo-klyk-05", "Point/tablet", "У вас диагноз — отсутствие нормального пятого игрока", "training-mannequin"], undefined),
    solo("Нелечебный случай", ["klyk", "v51-solo-klyk-06", "Nod", "Я вам как врач говорю: это уже не лечится", "training-mannequin"], undefined),
    solo("Микрофон", ["klyk", "v51-solo-klyk-07", "Phone/mute", "Ща, микрофон выключу, две секунды", "mute-icon"], undefined),
    solo("Приём окончен", ["klyk", "v51-solo-klyk-08", "Phone", "Приём окончен. У меня созвон", "open-tablet"], undefined),
    solo("Личные обстоятельства", ["klyk", "v51-solo-klyk-09", "Phone", "Это не я ливнул. Это обстоятельства личного характера", null], undefined),
    solo("Опять звонит", ["klyk", "v51-solo-klyk-10", "Phone/phone", "Мужики, я уже освободился... А, нет, опять звонит", null], ["klyk", "Phone/phone", "phone-ring"]),
    solo("Османский кризис", ["fazzy", "v51-solo-fazzy-01", "Point/formula", "Зачем мне выходить из дома? У меня Османская империя разваливается", "campaign-war-map"], undefined),
    solo("Ты просто неправ", ["fazzy", "v51-solo-fazzy-02", "Gesture", "Да не спорю я, блять. Я объясняю, почему ты неправ", null], undefined),
    solo("Полноценный рацион", ["fazzy", "v51-solo-fazzy-03", "Eat/bottle", "Пельмени, картошка, тархун. Полноценный рацион", "tarragon-bottle"], undefined),
    solo("Ещё двести лет", ["fazzy", "v51-solo-fazzy-04", "Point/formula", "Я помоюсь, когда закончу кампанию. Осталось всего двести лет", "campaign-war-map"], undefined),
    solo("Большая стратегия", ["fazzy", "v51-solo-fazzy-05", "Point", "Ты просто недостаточно интеллектуально развит для Europa Universalis", null], undefined),
    solo("Три фронта", ["fazzy", "v51-solo-fazzy-06", "Gesture/formula", "Какой душ? У меня война на три фронта!", "campaign-war-map"], undefined),
    solo("Вкратце", ["fazzy", "v51-solo-fazzy-07", "Point/tablet", "Я вчера трёхчасовой видос посмотрел. Сейчас вкратце перескажу", "open-tablet"], undefined),
    solo("Кризис пельменей", ["fazzy", "v51-solo-fazzy-08", "Eat", "Пельмени кончились. Вот это настоящий экономический кризис", "empty-dumplings-bowl"], undefined),
    solo("Четырнадцать таблиц", ["fazzy", "v51-solo-fazzy-09", "Gesture/formula", "Ваши игры для казуалов. У меня одна кнопка открывает четырнадцать таблиц", "open-tablet"], undefined),
    solo("Исторические обстоятельства", ["fazzy", "v51-solo-fazzy-10", "Nod", "Я не проиграл. Просто исторические обстоятельства сложились неблагоприятно", null], undefined),
    solo("Переборщил", ["proxy", "v51-solo-proxy-01", "Sit/rest", "Блять, я сегодня так переел, вообще двигаться не могу", "dessert"], undefined),
    solo("Кажется, заболеваю", ["proxy", "v51-solo-proxy-02", "Phone", "Мне кажется, я заболеваю", null], undefined),
    solo("День отдыха", ["proxy", "v51-solo-proxy-03", "Sit/rest", "Сегодня точно не тренируюсь. Организму нужен отдых", null], ["proxy", "Sit/rest", "dumbbell"]),
    solo("Завтра начну", ["proxy", "v51-solo-proxy-04", "Stand", "Завтра начинаю новую жизнь. Сегодня уже поздно", "tomorrow-calendar"], undefined),
    solo("Гений Рэшфорд", ["proxy", "v51-solo-proxy-05", "Point/tablet", "Рэшфорд — гений. Просто вы футбол не понимаете", "rashford-scarf"], undefined),
    solo("Не мой типаж", ["proxy", "v51-solo-proxy-06", "Gesture", "Она просто не мой типаж", "wayfinding-sign"], undefined),
    solo("Одна катка", ["proxy", "v51-solo-proxy-07", "Phone/game", "Ща одну катку в Valorant и спать", "match-panel"], undefined),
    solo("Вообще без сил", ["proxy", "v51-solo-proxy-08", "Sit", "Мужики, я вообще без сил. Давайте ещё одну", null], undefined),
    solo("Команда вокруг Маркуса", ["proxy", "v51-solo-proxy-09", "Point/tablet", "Я бы на месте тренера построил всю команду вокруг Рэшфорда", "rashford-scarf"], undefined),
    solo("Тяжёлый день", ["proxy", "v51-solo-proxy-10", "Sit/rest", "У меня сегодня тяжёлый день. Я слишком много думал о тренировке", null], ["proxy", "Sit/rest", "dumbbell"]),
    solo("Куда пошёл?", ["serge", "v51-solo-serge-01", "Gesture/roundlost", "Сученыш, ты куда пошёл?!", null], undefined),
    solo("Окай, Гарри", ["serge", "v51-solo-serge-02", "Nod", "Окай, Гарри", null], undefined),
    solo("Дякую", ["serge", "v51-solo-serge-03", "Nod", "Дякую, чемпион", null], undefined),
    solo("Ну зачем?", ["serge", "v51-solo-serge-04", "Nod", "Чемпион... Ну зачем?", null], undefined),
    solo("Как выиграть?", ["serge", "v51-solo-serge-05", "Gesture/roundlost", "Блять, как мне выиграть игру с такими ракалами?", "match-panel"], undefined),
    solo("Мини-карта", ["serge", "v51-solo-serge-06", "Point/tablet", "Мужики, вы хотя бы на мини-карту иногда смотрите?", "match-panel"], undefined),
    solo("Доставка и катка", ["serge", "v51-solo-serge-07", "Phone/delivery", "Я сейчас одновременно тащу катку и принимаю доставку", "delivery-bag"], undefined),
    solo("Кто играет на победу?", ["serge", "v51-solo-serge-08", "Gesture", "Кто из вас, блять, играет на победу? Просто интересно", null], undefined),
    solo("Курьер с макро", ["serge", "v51-solo-serge-09", "Eat/delivery", "Курьер приехал. У него макро лучше, чем у нашей команды", "delivery-bag"], undefined),
    solo("Ещё одна", ["serge", "v51-solo-serge-10", "Gesture/game", "Всё, последняя катка. Если проиграем — ещё одна", "match-panel"], undefined),
];
export const friendsV51Shared = [
    scene('v51-shared-01', "Десять голов", [
        ["malder", "v51-shared-01-01-malder", "Gesture/rank", "Десять голов. Ну нормально сыграли"],
        ["serge", "v51-shared-01-02-serge", "Point/tablet", "Сученыш, нормально для кого?"],
    ], [[0, "malder", "Point/rank", "rematch-score"]]),
    scene('v51-shared-02', "Великая сборная", [
        ["malder", "v51-shared-02-01-malder", "Point/tablet", "Кабо-Верде — будущее мирового футбола"],
        ["proxy", "v51-shared-02-02-proxy", "Nod", "А Рэшфорд?"],
        ["malder", "v51-shared-02-03-malder", "Gesture", "При чём тут вообще Рэшфорд, блять?"],
    ], [[0, "malder", "Gesture", "cape-verde-shirt"]]),
    scene('v51-shared-03', "Третья футболка", [
        ["serge", "v51-shared-03-01-serge", "Gesture", "Вова, зачем тебе новая футболка?"],
        ["malder", "v51-shared-03-02-malder", "Point/tablet", "Кабо-Верде скоро играет"],
        ["serge", "v51-shared-03-03-serge", "Nod", "Окай, Гарри"],
    ], [[0, "malder", "Gesture", "cape-verde-shirt"]]),
    scene('v51-shared-04', "Сорокаминутная аналитика", [
        ["malder", "v51-shared-04-01-malder", "Point/tablet", "Я вам сейчас быстро объясню"],
        ["fazzy", "v51-shared-04-02-fazzy", "Gesture/formula", "Ты исходишь из неправильной предпосылки"],
        ["serge", "v51-shared-04-03-serge", "Sit", "Блять, опять началось"],
    ], []),
    scene('v51-shared-05', "Медицинский диагноз", [
        ["klyk", "v51-shared-05-01-klyk", "Point/tablet", "У тебя серьёзное заболевание"],
        ["proxy", "v51-shared-05-02-proxy", "Gesture", "Я так и знал!"],
        ["klyk", "v51-shared-05-03-klyk", "Nod", "Лень"],
    ], [[0, "klyk", "Phone", "training-mannequin"]]),
    scene('v51-shared-06', "Болезнь Прокси", [
        ["proxy", "v51-shared-06-01-proxy", "Sit", "Мне кажется, температура поднимается"],
        ["klyk", "v51-shared-06-02-klyk", "Phone", "Мерил?"],
        ["proxy", "v51-shared-06-03-proxy", "Nod", "Нет, но мне кажется"],
    ], [[0, "klyk", "Point", "training-mannequin"]]),
    scene('v51-shared-07', "Созвон", [
        ["klyk", "v51-shared-07-01-klyk", "Gesture", "Мужики, сегодня точно играю"],
        ["serge", "v51-shared-07-02-serge", "Nod", "Дякую, чемпион"],
        ["klyk", "v51-shared-07-03-klyk", "Phone", "Ща я с малышкой на телефоне"],
    ], [[2, "klyk", "Phone/phone", "phone-ring"]]),
    scene('v51-shared-08', "Срочная операция", [
        ["klyk", "v51-shared-08-01-klyk", "Phone", "У меня срочная операция"],
        ["malder", "v51-shared-08-02-malder", "Point", "Какая?"],
        ["klyk", "v51-shared-08-03-klyk", "Phone/mute", "Нужно микрофон выключить"],
    ], [[2, "klyk", "Phone", "mute-icon"]]),
    scene('v51-shared-09', "Исторический душ", [
        ["serge", "v51-shared-09-01-serge", "Gesture", "Фаззи, ты сегодня мыться собираешься?"],
        ["fazzy", "v51-shared-09-02-fazzy", "Point/formula", "У меня война с Францией"],
        ["serge", "v51-shared-09-03-serge", "Nod", "Окай, Гарри"],
    ], [[1, "fazzy", "Point", "campaign-war-map"]]),
    scene('v51-shared-10', "Экономика пельменей", [
        ["fazzy", "v51-shared-10-01-fazzy", "Point/formula", "У меня кризис снабжения"],
        ["proxy", "v51-shared-10-02-proxy", "Nod", "В игре?"],
        ["fazzy", "v51-shared-10-03-fazzy", "Eat", "Пельмени закончились"],
    ], [[2, "fazzy", "Eat", "empty-dumplings-bowl"]]),
    scene('v51-shared-11', "Тархуновая дипломатия", [
        ["malder", "v51-shared-11-01-malder", "Gesture", "Поделись тархуном"],
        ["fazzy", "v51-shared-11-02-fazzy", "Eat/bottle", "Стратегические ресурсы не передаются без договора"],
    ], [[1, "fazzy", "Eat", "tarragon-bottle"]]),
    scene('v51-shared-12', "Великий полководец", [
        ["fazzy", "v51-shared-12-01-fazzy", "Point/formula", "Я управляю половиной Европы"],
        ["serge", "v51-shared-12-02-serge", "Gesture", "А своей линией в Лиге управлять можешь?"],
    ], [[0, "fazzy", "Point", "campaign-war-map"]]),
    scene('v51-shared-13', "Научный подход", [
        ["fazzy", "v51-shared-13-01-fazzy", "Point/formula", "Я вчера смотрел видео на эту тему"],
        ["malder", "v51-shared-13-02-malder", "Nod", "Какое?"],
        ["fazzy", "v51-shared-13-03-fazzy", "Gesture", "Три часа идёт. Щас перескажу"],
        ["serge", "v51-shared-13-04-serge", "Sit", "Нет, блять"],
    ], [[2, "fazzy", "Point", "open-tablet"]]),
    scene('v51-shared-14', "Тренировка года", [
        ["proxy", "v51-shared-14-01-proxy", "Sit", "Всё, хватит"],
        ["serge", "v51-shared-14-02-serge", "Gesture", "Ты её даже не поднял нормально"],
        ["proxy", "v51-shared-14-03-proxy", "Nod/rest", "Организм нужно слушать"],
    ], [[0, "proxy", "Lift/weight", "dumbbell"]]),
    scene('v51-shared-15', "Переедание", [
        ["proxy", "v51-shared-15-01-proxy", "Sit", "Я пиздец переел"],
        ["serge", "v51-shared-15-02-serge", "Eat/delivery", "Будешь десерт?"],
        ["proxy", "v51-shared-15-03-proxy", "Eat", "Ну чуть-чуть"],
    ], [[1, "serge", "Eat", "dessert"]]),
    scene('v51-shared-16', "Новая жизнь", [
        ["proxy", "v51-shared-16-01-proxy", "Stand", "С завтрашнего дня всё меняю"],
        ["fazzy", "v51-shared-16-02-fazzy", "Point/formula", "Ты вчера говорил то же самое"],
        ["proxy", "v51-shared-16-03-proxy", "Sit", "Вчера был тяжёлый день"],
    ], [[0, "proxy", "Point", "tomorrow-calendar"]]),
    scene('v51-shared-17', "Знакомство", [
        ["proxy", "v51-shared-17-01-proxy", "Gesture", "Мне кажется, я ей понравился"],
        ["serge", "v51-shared-17-02-serge", "Point", "Она у тебя дорогу спросила"],
        ["proxy", "v51-shared-17-03-proxy", "Nod", "Ну это уже начало"],
    ], [[0, "proxy", "Gesture", "wayfinding-sign"]]),
    scene('v51-shared-18', "Адвокат Рэшфорда", [
        ["malder", "v51-shared-18-01-malder", "Point/tablet", "На левом фланге будто вообще никого не было."],
        ["proxy", "v51-shared-18-02-proxy", "Gesture", "Ты вообще матчи смотрел?"],
        ["malder", "v51-shared-18-03-malder", "Nod", "Смотрел"],
        ["proxy", "v51-shared-18-04-proxy", "Point", "Значит, неправильно смотрел"],
    ], [[0, "proxy", "Gesture", "rashford-scarf"]]),
    scene('v51-shared-19', "Курьерский бафф", [
        ["serge", "v51-shared-19-01-serge", "Phone/delivery", "Ща, доставка приехала"],
        ["malder", "v51-shared-19-02-malder", "Nod", "Ты же недавно заказывал"],
        ["serge", "v51-shared-19-03-serge", "Eat", "Это другое"],
    ], [[0, "serge", "Eat", "delivery-bag"]]),
    scene('v51-shared-20', "Лучший игрок команды", [
        ["serge", "v51-shared-20-01-serge", "Point/delivery", "Курьер за десять минут карту пересёк"],
        ["fazzy", "v51-shared-20-02-fazzy", "Nod", "И что?"],
        ["serge", "v51-shared-20-03-serge", "Gesture", "Уже больше пользы, чем от нашего лесника"],
    ], [[0, "serge", "Point", "delivery-bag"]]),
    scene('v51-shared-21', "Последняя катка", [
        ["serge", "v51-shared-21-01-serge", "Gesture/game", "Всё, последняя"],
        ["proxy", "v51-shared-21-02-proxy", "Nod", "Точно?"],
        ["serge", "v51-shared-21-03-serge", "Gesture", "Пока не выиграем"],
    ], [[0, "serge", "Gesture", "match-panel"]]),
    scene('v51-shared-22', "Чемпионы", [
        ["serge", "v51-shared-22-01-serge", "Gesture", "Чемпион"],
        ["malder", "v51-shared-22-02-malder", "Nod", "Чего?"],
        ["serge", "v51-shared-22-03-serge", "Nod", "Ничего. Просто чемпион"],
    ], [[2, "serge", "Nod", "reaction-pause"]]),
    scene('v51-shared-23', "Анализ поражения", [
        ["malder", "v51-shared-23-01-malder", "Point/tablet", "Тут проблема в макро"],
        ["fazzy", "v51-shared-23-02-fazzy", "Point/formula", "Нет, проблема в стратегии"],
        ["serge", "v51-shared-23-03-serge", "Gesture/roundlost", "Проблема в том, что вы фидили, блять"],
    ], [[0, "malder", "Point", "match-panel"]]),
    scene('v51-shared-24', "Медицинская справка", [
        ["proxy", "v51-shared-24-01-proxy", "Sit", "Клык, выпиши мне справку, что сегодня нельзя играть"],
        ["klyk", "v51-shared-24-02-klyk", "Phone/tablet", "Диагноз — слабый аим"],
    ], [[1, "klyk", "Phone", "training-mannequin"]]),
    scene('v51-shared-25', "Гитарный концерт", [
        ["fazzy", "v51-shared-25-01-fazzy", "Point", "Аккорд неправильно взял"],
        ["malder", "v51-shared-25-02-malder", "Gesture", "Блять, ты и в музыке эксперт?"],
    ], [[0, "malder", "Strum/guitar", "guitar"]]),
    scene('v51-shared-26', "Гилтикус", [
        ["malder", "v51-shared-26-01-malder", "Point/tablet", "Я Гилтикус нашёл и на стрим попал"],
        ["proxy", "v51-shared-26-02-proxy", "Gesture", "А как ты вообще это сделал?"],
        ["malder", "v51-shared-26-03-malder", "Nod", "Макро, брат"],
    ], [[0, "malder", "Point", "open-tablet"]]),
    scene('v51-shared-27', "Картофельная монополия", [
        ["fazzy", "v51-shared-27-01-fazzy", "Point/formula", "Картошка — основа экономики"],
        ["serge", "v51-shared-27-02-serge", "Gesture", "А пельмени?"],
        ["fazzy", "v51-shared-27-03-fazzy", "Eat", "Военно-промышленный комплекс"],
    ], [[0, "fazzy", "Eat", "potato-crate"]]),
    scene('v51-shared-28', "Пять игроков", [
        ["proxy", "v51-shared-28-01-proxy", "Gesture/join", "Мужики, нас пятеро. Погнали"],
        ["klyk", "v51-shared-28-02-klyk", "Phone", "Ща я с малышкой на телефоне"],
        ["serge", "v51-shared-28-03-serge", "Nod", "Четверо. Нас четверо"],
    ], [[1, "klyk", "Phone/phone", "phone-ring"]]),
    scene('v51-shared-29', "Valorant против Лиги", [
        ["proxy", "v51-shared-29-01-proxy", "Gesture/game", "Пошли в Valorant"],
        ["serge", "v51-shared-29-02-serge", "Gesture", "Пошли в Лигу"],
        ["fazzy", "v51-shared-29-03-fazzy", "Point/formula", "У меня Europa Universalis"],
        ["malder", "v51-shared-29-04-malder", "Nod", "Deadlock"],
    ], [[4, "klyk", "Phone/mute", "mute-icon"]]),
    scene('v51-shared-30', "Четырнадцать таблиц", [
        ["fazzy", "v51-shared-30-01-fazzy", "Point/formula", "Я открыл четырнадцать таблиц. Это только главное меню."],
        ["malder", "v51-shared-30-02-malder", "Gesture", "Блять, что это сейчас было?"],
        ["serge", "v51-shared-30-03-serge", "Nod", "Окай, Гарри"],
    ], [[0, "fazzy", "Nod/tablet", "campaign-war-map"]]),
    scene('v51-shared-31', "Спортивный эксперт", [
        ["proxy", "v51-shared-31-01-proxy", "Point/tablet", "Видишь левый фланг? Туда надо смещаться, а не топтаться в центре."],
        ["malder", "v51-shared-31-02-malder", "Gesture", "Пошли в Rematch"],
        ["proxy", "v51-shared-31-03-proxy", "Sit/rest", "Не, я сегодня устал"],
    ], [[0, "proxy", "Point", "match-panel"]]),
    scene('v51-shared-32', "Новогодние обещания", [
        ["proxy", "v51-shared-32-01-proxy", "Stand", "В новом году начинаю тренироваться"],
        ["fazzy", "v51-shared-32-02-fazzy", "Point/formula", "Закончу кампанию"],
        ["malder", "v51-shared-32-03-malder", "Gesture/tablet", "Кабо-Верде выиграет"],
        ["serge", "v51-shared-32-04-serge", "Gesture", "Наконец-то возьму нормальный рейтинг"],
        ["klyk", "v51-shared-32-05-klyk", "Phone", "Ща договорю по телефону"],
    ], [[0, "malder", "Strum/warm-holiday", "guitar"], [4, "klyk", "Phone/phone", "phone-ring"]]),
    scene('v51-shared-33', "Общий обед", [
        ["serge", "v51-shared-33-01-serge", "Eat/delivery", "Доставка приехала. Так, кто брал сладкое?"],
        ["fazzy", "v51-shared-33-02-fazzy", "Eat", "Пельмени отдельно. Это стратегический запас."],
        ["proxy", "v51-shared-33-03-proxy", "Sit", "Блять, я уже переел."],
        ["malder", "v51-shared-33-04-malder", "Point/tablet", "Так, смотрим состав. Во-первых, там два вида муки."],
        ["serge", "v51-shared-33-05-serge", "Nod", "Вова, пожалуйста, просто ешь"],
    ], [[0, "serge", "Eat", "delivery-bag"], [1, "fazzy", "Eat", "dumplings-bowl"], [2, "proxy", "Sit", "dessert"]]),
    scene('v51-shared-34', "Новогодний консилиум", [
        ["klyk", "v51-shared-34-01-klyk", "Point/tablet", "У всех вас серьёзные проблемы"],
        ["malder", "v51-shared-34-02-malder", "Gesture", "Обоснуй"],
        ["fazzy", "v51-shared-34-03-fazzy", "Point/formula", "У тебя есть источник?"],
        ["proxy", "v51-shared-34-04-proxy", "Sit", "Я же говорил, что заболеваю"],
        ["serge", "v51-shared-34-05-serge", "Nod", "Дякую, чемпион"],
    ], [[0, "klyk", "Phone", "training-mannequin"]]),
    scene('v51-shared-35', "Идеальная команда", [
        ["serge", "v51-shared-35-01-serge", "Gesture", "Мужики, сегодня без ругани, играем спокойно"],
        ["malder", "v51-shared-35-02-malder", "Point/tablet", "Главное — макро"],
        ["fazzy", "v51-shared-35-03-fazzy", "Point/formula", "Не согласен"],
        ["proxy", "v51-shared-35-04-proxy", "Sit", "Я устал"],
        ["klyk", "v51-shared-35-05-klyk", "Phone", "Ща я с малышкой на телефоне"],
        ["serge", "v51-shared-35-06-serge", "Gesture/roundlost", "Блять"],
    ], [[4, "klyk", "Phone/phone", "phone-ring"], [5, "serge", "Nod", "reaction-pause"]]),
];
