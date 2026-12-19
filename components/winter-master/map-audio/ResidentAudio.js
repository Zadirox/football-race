import { PersonalVoicePaths } from './VoiceChoices';
import { residentVoiceV66 } from './ResidentVoiceV66';
import { sceneById } from '../map-residents/catalog';
import { voiceTimesV65 } from '../map-residents/friends-v65';
import { voiceTakeV68 } from '../map-residents/friends-v68';
import legacyVoiceTimes from '../map-residents/friends-v51-timing.json';
import directedVoiceTimes from '../map-residents/friends-v52-timing.json';
import emotionalVoiceTimes from '../map-residents/friends-v53-timing.json';
const emotional = emotionalVoiceTimes;
const revised = directedVoiceTimes;
const measured = legacyVoiceTimes;
const soundNames = new Set(['guitar', 'tablet', 'phone', 'join', 'mute', 'miracle', 'formula', 'anime', 'anime-voice', 'bottle', 'weight', 'rest', 'roundlost', 'game', 'skate', 'rank', 'delivery', 'warm-holiday', 'v65-ping-1', 'v65-ping-2', 'v65-ping-3', 'v65-guitar-tick', 'v65-steam']);
export function residentTracks(cue) {
    if (cue.phase !== 'beat' || typeof cue.beat !== 'number' || cue.beat < 0 || !Number.isInteger(cue.beat))
        return [];
    const entry = Object.hasOwn(sceneById, cue.scene) ? sceneById[cue.scene]?.beats[cue.beat] : undefined;
    if (!entry)
        return [];
    const sound = cue.sound ?? entry.sound, text = entry.text;
    const tracks = [];
    if (sound && soundNames.has(sound))
        tracks.push({ file: 'sfx/' + sound + '.mp3', bus: sound === 'guitar' || sound === 'miracle' || sound === 'warm-holiday' ? 'music' : 'sfx', gain: sound === 'warm-holiday' ? .24 : sound === 'phone' ? .32 : .39 });
    if ((text || entry.delivery === 'reaction') && entry.delivery !== 'caption') {
        const personal = entry.voice && entry.voice.startsWith(entry.actor + '-') && /^[a-z][a-z0-9-]{2,64}$/.test(entry.voice) ? entry.voice : undefined;
        const voiced = entry.voice && /^v5[12]-(?:solo|shared|reaction)-[a-z0-9][a-z0-9-]{0,62}$/.test(entry.voice) ? entry.voice : undefined;
        const v65 = entry.voice && /^v65-line-[a-z]+-\d{2}$/.test(entry.voice) && Object.hasOwn(voiceTimesV65, entry.voice) ? entry.voice : undefined;
        const file = (entry.voice ? voiceTakeV68(entry.voice)?.file : undefined) ?? residentVoiceV66(cue.scene, cue.beat)?.file ?? (v65 ? 'voice-v65/' + v65 + '.mp3' : voiced ? (Object.hasOwn(emotional, voiced) ? 'voice-v53/' : voiced.startsWith('v52-') || Object.hasOwn(revised, voiced) ? 'voice-v52/' : 'voice-v51/') + voiced + '.mp3' : personal ? 'voice-original/' + personal + '.mp3' : PersonalVoicePaths[cue.scene + '-' + (cue.beat + 1)]);
        // An unregistered beat keeps its subtitle; never swap in a generic voice.
        if (file)
            tracks.push({ file, bus: 'voice', gain: .67, at: sound ? .065 : 0 });
    }
    return tracks;
}
export function residentPreload(scene) {
    const input = Object.hasOwn(sceneById, scene) ? sceneById[scene] : undefined;
    if (!input)
        return [];
    return [...new Set(input.beats.flatMap((b, beat) => residentTracks({ id: b.actor, scene, phase: 'beat', beat, u: .5, v: .5 }).map(t => t.file)))];
}
export function residentVoiceDuration(cue) {
    const track = residentTracks(cue).find(x => x.bus === 'voice');
    if (!track)
        return 0;
    const id = track.file.split('/').at(-1)?.replace(/\.mp3$/, '') ?? '';
    const voice = typeof cue.beat === 'number' ? sceneById[cue.scene]?.beats[cue.beat]?.voice : undefined;
    return (voice ? voiceTakeV68(voice)?.seconds : undefined) ?? (typeof cue.beat === 'number' ? residentVoiceV66(cue.scene, cue.beat)?.seconds : undefined) ?? voiceTimesV65[id] ?? emotional[id] ?? revised[id] ?? measured[id] ?? Math.max(.66, Math.min(7, .42 + (cue.text?.length ?? 12) * .063));
}
export function residentVoicePlan(scene) {
    const script = sceneById[scene];
    if (!script)
        return { scriptSeconds: 0, tracks: [] };
    const tracks = script.beats.flatMap((b, beat) => {
        const cue = { id: b.actor, scene, phase: 'beat', beat, u: .5, v: .5, text: b.text };
        const out = residentTracks(cue).find(x => x.bus === 'voice');
        return out ? [{ file: out.file, seconds: residentVoiceDuration(cue) }] : [];
    });
    return { scriptSeconds: script.duration, tracks };
}
