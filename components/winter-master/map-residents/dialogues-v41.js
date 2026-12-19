const line = (at, actor, action, text, sound) => ({ at, actor, action, text, sound, delivery: 'speech' });
const action = (at, actor, pose, sound) => ({ at, actor, action: pose, sound });
const shared = (id, title, cast, duration, beats, final) => ({ id, title, cast, duration, beats, final, kind: 'shared' });
export const phoneLine = 'Ща я с малышкой на телефоне';
/** Stable scene IDs. The intervals include room for the original or pre-rendered voice and a natural answer gap. */
export const dialogues41 = [
    shared('shared-malder-klyk', 'Гениальная аналитика', ['malder', 'klyk'], 12.5, [
        line(.45, 'malder', 'Point', 'Клык, ты понимаешь, что вся проблема в макроигре?', 'tablet'),
        action(3.92, 'klyk', 'Phone', 'phone'),
        line(4.34, 'klyk', 'Phone', phoneLine),
        action(6.88, 'klyk', 'Nod', 'mute'),
        line(7.46, 'malder', 'Gesture', 'Так вот, если мы рассмотрим ситуацию с другой стороны…')
    ]),
    shared('shared-malder-fazzy', 'Битва интеллектов', ['malder', 'fazzy'], 15.8, [
        line(.45, 'malder', 'Point', 'Вообще-то всё не так однозначно', 'tablet'),
        line(3.08, 'fazzy', 'Gesture', 'Нет, ты просто не понимаешь, о чём говоришь', 'formula'),
        line(6.53, 'malder', 'Nod', 'Так я тебе ещё даже не объяснил'),
        line(9.68, 'fazzy', 'Point', 'Потому что я уже знаю, к чему ты ведёшь')
    ], 'Дискуссия продолжается уже 47 минут'),
    shared('shared-malder-serge', 'Теория против практики', ['malder', 'serge'], 10.9, [
        line(.45, 'malder', 'Point', 'Так. Для начала надо разобраться с общей стратегией', 'tablet'),
        line(4.92, 'serge', 'Gesture', 'Я уже выиграл', 'rank'),
        line(6.38, 'malder', 'Nod', 'Нет, подожди, я ещё не закончил')
    ]),
    shared('shared-proxy-serge', 'Спортивный режим', ['proxy', 'serge'], 12, [
        action(.36, 'serge', 'Lift', 'weight'),
        action(1.47, 'serge', 'Gesture', 'rank'),
        line(2.06, 'proxy', 'Sit', 'Я сегодня уже тренировался'),
        line(4.84, 'serge', 'Nod', 'Ну давай ещё раз'),
        line(7.23, 'proxy', 'Sit', 'Не, сегодня восстановление', 'rest')
    ]),
    shared('shared-proxy-klyk', 'Собираем пати', ['proxy', 'klyk'], 10.7, [
        line(.45, 'proxy', 'Phone', 'Клык, погнали катку', 'join'),
        line(3.23, 'klyk', 'Phone', phoneLine),
        action(5.85, 'klyk', 'Nod', 'mute'),
        line(6.46, 'proxy', 'Nod', 'Понятно')
    ]),
    shared('shared-fazzy-serge', 'Неправильная победа', ['fazzy', 'serge'], 13.4, [
        line(.45, 'serge', 'Gesture', 'Ну всё, выиграли', 'rank'),
        line(2.77, 'fazzy', 'Point', 'Ты вообще неправильно сыграл', 'formula'),
        line(5.87, 'serge', 'Nod', 'Но мы выиграли'),
        line(8.62, 'fazzy', 'Eat', 'Это не показатель')
    ]),
    shared('shared-newyear', 'Новогодняя встреча', ['malder', 'klyk', 'fazzy', 'proxy', 'serge'], 24, [
        action(.15, 'malder', 'Strum', 'warm-holiday'),
        line(1.18, 'proxy', 'Gesture', 'Ну что, ребята, с Нового года начинаем новую жизнь?'),
        line(5.32, 'malder', 'Point', 'Вообще-то Новый год привычки не меняет'),
        line(10.21, 'fazzy', 'Gesture', 'Ты сейчас абсолютно неправильно рассуждаешь'),
        line(13.71, 'serge', 'Eat', 'Ща, погодите, доставка приехала', 'delivery'),
        line(17.16, 'klyk', 'Phone', phoneLine),
        action(20.24, 'malder', 'Strum'),
        action(20.55, 'fazzy', 'Eat'),
        action(20.76, 'proxy', 'Nod'),
        action(21.18, 'serge', 'Phone')
    ], 'FootballRace. Всё как обычно'),
];
