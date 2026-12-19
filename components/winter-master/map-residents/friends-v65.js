import script from './friends-v65-script.json';
import times from './friends-v65-timing.json';
export const voiceTimesV65 = times;
const props = {
    'screenshot-0': 'rematch-score', 'steam-0': 'campaign-war-map', 'steam-2': 'potato-crate',
    'muted-0': 'mute-icon', 'delivery-0': 'delivery-bag', 'ready-1': 'match-panel',
    'stillness-0': 'phone-ring', 'scouting-1': 'rashford-scarf', 'door-4': 'phone-ring',
    'rush-0': 'match-panel', 'lobby-2': 'open-tablet', 'tree-6': 'dumplings-bowl',
};
const reactions = { 'string-4': 1.32, 'lobby-3': 3.04 };
const reactionVoices = { 'string-4': 'v52-reaction-malder', 'lobby-3': 'v52-reaction-proxy' };
export const roundResidentTime = (n) => Math.round(n * 1000) / 1000;
export const friendsV65Shared = script.map(row => {
    let cursor = .4;
    const beats = [];
    for (const [index, [actor, action, text, pause, sound]] of row.beats.entries()) {
        const key = row.id + '-' + index, voiceId = 'v65-line-' + row.id + '-' + String(index).padStart(2, '0');
        const prop = props[key], reaction = reactionVoices[key];
        const at = roundResidentTime(cursor);
        const base = { at, actor, action, ...(sound ? { sound } : {}), ...(prop ? { prop } : {}) };
        beats.push(text && Object.hasOwn(voiceTimesV65, voiceId)
            ? { ...base, text, voice: voiceId, pauseAfter: pause, delivery: 'speech' }
            : text ? { ...base, text, delivery: 'caption' } : base);
        cursor = at + (text ? Object.hasOwn(voiceTimesV65, voiceId) ? voiceTimesV65[voiceId] + (sound ? .065 : 0) : Math.max(2.1, Math.min(5.1, 1.7 + text.length * .046)) : .18) + pause;
        if (reaction) {
            // A local, previously released voice reaction, not a generic laugh loop.
            const actor = reaction.endsWith('proxy') ? 'proxy' : 'malder';
            beats.push({ at: roundResidentTime(cursor), actor, action: 'Nod', voice: reaction, delivery: 'reaction', pauseAfter: .12 });
            cursor += reactions[key] + .14;
        }
    }
    return {
        id: row.id === 'tree' ? 'shared-newyear' : 'v65-shared-' + row.id,
        title: row.title, cast: row.cast, kind: 'shared', beats,
        duration: roundResidentTime(cursor + .20),
    };
});
