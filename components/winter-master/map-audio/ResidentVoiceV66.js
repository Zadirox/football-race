import data from './ResidentVoiceV66.json';
// IDs are authored scene/beat pairs, never generated from displayed text.
const takes = data;
export const residentVoiceV66 = (scene, beat) => {
    const key = scene + ':' + beat;
    return Object.hasOwn(takes, key) ? takes[key] : undefined;
};
