import media from './friends-v68-takes.json';
const takes = media;
export const voiceTakeV68 = (id) => Object.hasOwn(takes, id) ? takes[id] : undefined;
const drafts = [
    { id: 'negotiations', title: 'Переговоры', cast: ['malder', 'klyk', 'fazzy', 'proxy', 'serge'], beats: [
            ['proxy', 'Gesture', 'Мужики, у меня есть предложение.', .15],
            ['serge', 'Nod', 'Нет.', .21],
            ['proxy', 'Gesture', 'Я ещё не сказал.', .16],
            ['serge', 'Gesture', 'А, ну извини. Давай.', .18],
            ['proxy', 'Point', 'В Валорант…', .15],
            // The existing meeting exit plays immediately after the final line.
        ] },
    { id: 'concert', title: 'Концерт', cast: ['malder', 'fazzy'], beats: [
            ['malder', 'Strum', null, .94, 'v65-guitar-tick'],
            ['fazzy', 'Gesture', 'А ты можешь…', .09],
            ['malder', 'Stand', 'Нет.', .22],
            ['malder', 'Strum', null, 1.26, 'v65-guitar-tick'],
        ] },
];
const round = (n) => Math.round(n * 1000) / 1000;
export const friendsV68Shared = drafts.map(row => {
    let cursor = .42;
    let spoken = 0;
    const beats = row.beats.map(([actor, action, text, pauseAfter, sound]) => {
        const base = { at: round(cursor), actor, action, ...(sound ? { sound } : {}) };
        if (!text) {
            cursor += .18 + pauseAfter;
            return base;
        }
        const voice = 'v68-line-' + row.id + '-' + String(spoken++).padStart(2, '0');
        const take = voiceTakeV68(voice);
        cursor += (take?.seconds ?? Math.max(1.05, Math.min(3.2, .65 + text.length * .052))) + pauseAfter;
        return take ? { ...base, text, voice, pauseAfter, delivery: 'speech' } : { ...base, text, delivery: 'caption' };
    });
    return { id: 'v68-shared-' + row.id, title: row.title, kind: 'shared', cast: row.cast, beats, duration: round(cursor + .18) };
});
