/** Audio presentation only. Timeline, cue identities, level sliders and speech gains are independent. */
export const CITY_ACCENTS = {
    bellLow: 'events/v69/bell-low.mp3',
    bellHigh: 'events/v69/bell-high.mp3',
    train: 'events/train.mp3',
};
export const CITY_COMFORT = {
    trainGain: .18,
    festiveGain: .21,
    localSampleGain: .14,
    localAccentGain: .085,
    accentAttack: .095,
    accentFilterFloor: 1000,
    accentFilterRange: 1780,
    effectGain: .74,
    effectFilter: 5100,
    musicGain: .86,
    musicFilter: 7600,
    rewardGain: .76,
};
/** Preserve speech and human reaction assets; effects are identified conservatively. */
const vocalCue = /(?:voice|santa-(?:line|grunt)|\/joke-\d+|\/laugh|snowman\/react|fan\/(?:call|answer)|ultra-chant|v40\/mythic-build-and-drop)(?:[^/]*)\.(?:ogg|mp3|wav)$/i;
const brightCue = /(?:horn|sting|fireworks|slam|whistle|ringtone|lid-pop|impact|collapse|crest|rattle|gift\/open|chime|riser)/i;
const environmentCue = /(?:\/(?:score|arena|aurora|tree|stands|rails|fade|peek|flight|settle|wave)\.|midnight-investigation)/i;
export function eggComfort(url, preview = false) {
    // Absolute/relative URL both supported; version query does not alter class.
    const file = url.split(/[?#]/, 1)[0].toLowerCase();
    if (vocalCue.test(file))
        return { gain: 1, hz: 0, attack: .008, tail: .09, pan: 1, voice: true };
    if (preview)
        return { gain: .59, hz: 3700, attack: .065, tail: .16, pan: .81, voice: false };
    if (brightCue.test(file))
        return { gain: .58, hz: 4000, attack: .045, tail: .17, pan: .87, voice: false };
    if (environmentCue.test(file))
        return { gain: .81, hz: 6500, attack: .115, tail: .25, pan: .9, voice: false };
    return { gain: .73, hz: 5400, attack: .027, tail: .12, pan: .9, voice: false };
}
