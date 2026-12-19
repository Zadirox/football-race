// Generated from published variant C files only. No private references.
const revisions = {
    "voice-personal/fazzy-iq-2.mp3": "4db4854f3e7c",
    "voice-personal/fazzy-newyear.mp3": "f5425282b4cc",
    "voice-personal/fazzy-not-proof.mp3": "16daa28e0192",
    "voice-personal/fazzy-sign-1.mp3": "f19454f84e0b",
    "voice-personal/fazzy-sign-2.mp3": "cafbec622eae",
    "voice-personal/fazzy-tarragon-2.mp3": "bdfe30effb95",
    "voice-personal/fazzy-wrong.mp3": "49bf1816cd26",
    "voice-personal/serge-again.mp3": "662ac114d67e",
    "voice-personal/serge-already.mp3": "459423ee5f3b",
    "voice-personal/serge-business-2.mp3": "dc64bbf015e9",
    "voice-personal/serge-newyear.mp3": "7968871a9c6b",
    "voice-personal/serge-rank-3.mp3": "320e53e474d0",
    "voice-personal/serge-won.mp3": "e99b79bfe59c",
    "voice-personal/shared-fazzy-serge-2.mp3": "00fc79e47bc9",
    "voice-personal/shared-fazzy-serge-3.mp3": "c304635c23df",
    "voice-personal/shared-malder-fazzy-4.mp3": "e5ff768cdfd8"
};
export const voiceAssetRevisionQuery = (file) => Object.hasOwn(revisions, file) ? "?rev=" + revisions[file] : "";
