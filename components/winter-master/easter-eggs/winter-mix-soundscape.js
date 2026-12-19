import { isEggId } from './achievement';
const additions = new Set(['snowman-powder', 'gift-music-box', 'fan-stand-drum', 'passenger-night-train', 'magic-tree-chorale', 'chimneySanta-bricks', 'manholeUltra-iron']);
const cue = (name, at, gain, length, pan = 0) => ({ file: 'audio/' + (additions.has(name) ? 'soundscape' : 'v693') + '/' + name + '.ogg', at, gain, length, pan });
export const ULTRA_SPEECH_AT = 2.06;
const arrivals = {
    grinch: cue('grinch-caper', .045, .90, 7.46, -.03),
    snowman: cue('snowman-powder', .033, .89, 2.4, .04),
    gift: cue('gift-music-box', .036, .89, 8.38),
    fan: cue('fan-stand-drum', .045, .83, 4.83, -.03),
    passenger: cue('passenger-night-train', .045, .84, 9.38, .04),
    magic: cue('magic-tree-chorale', .045, .86, 10.72, .04),
    chimneySanta: cue('chimneySanta-bricks', .037, .89, 3.99, -.03),
    manholeUltra: cue('manholeUltra-iron', .026, .86, 4.99),
};
export function winterFirstCue(id) {
    return isEggId(id) ? { ...arrivals[id] } : undefined;
}
/** Keep art and event clocks authoritative. All map audio is local, with sparse effects outside speech. */
export function winterSceneCues(def, media, klyk) {
    if (!isEggId(def.id))
        return undefined;
    const first = winterFirstCue(def.id);
    if (def.id === 'grinch' && klyk) {
        const voice = klyk.cues.filter(x => /(?:^|\/)voice-personal\.ogg$/i.test(x.file));
        return [
            { ...first, length: Math.min(first.length ?? Infinity, Math.max(0, klyk.times.revealAt - first.at)) },
            cue('klyk-dossier', klyk.times.revealAt, .89, Math.min(8.65, Math.max(0, klyk.times.countdownAt - klyk.times.revealAt))),
            cue('klyk-handset', klyk.times.ringAt, .78, .8, .06),
            ...voice,
            cue('klyk-seal', klyk.times.finalAt, .84, .94),
        ];
    }
    if (def.id === 'chimneySanta') {
        const line = (media.cues ?? def.cues ?? []).find(x => x.file === 'audio/v34/santa-line.mp3');
        return line ? [first, { ...line, gain: line.gain * .64, pan: line.pan * .75 }] : [first];
    }
    if (def.id === 'manholeUltra')
        return [first, cue('ultra-voice', ULTRA_SPEECH_AT, .83, 1.88, .025)];
    return [first];
}
