export const mixerDefaults = {
  master: .70, ambience: .15, sfx: .45, voice: .65,
  eggs: .45, automaticDialogue: 1, cinematics: .45, ui: .25,
} as const;
export type MixerChannel = keyof typeof mixerDefaults;
export type WinterMixerLevels = Record<MixerChannel, number>;
const key = 'footballrace:winter-map-mixer:v1';
export const winterMixerEvent = 'footballrace:winter-map-mixer';

/** Forward-compatible with existing four-channel saved profiles. */
export function normalizeWinterMixer(saved: unknown): WinterMixerLevels {
  const values: WinterMixerLevels = { ...mixerDefaults };
  if (!saved || typeof saved !== 'object') return values;
  for (const id of Object.keys(values) as MixerChannel[]) {
    const gain = (saved as Record<string, unknown>)[id];
    if (typeof gain === 'number' && Number.isFinite(gain)) values[id] = Math.max(0, Math.min(1, gain));
  }
  return values;
}

export function readWinterMixer(): WinterMixerLevels {
  try {
    return normalizeWinterMixer(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch { return normalizeWinterMixer(null); }
}

export function saveWinterMixer(levels: WinterMixerLevels) {
  const next = normalizeWinterMixer(levels);
  try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Keep current session. */ }
  window.dispatchEvent(new CustomEvent(winterMixerEvent, { detail: next }));
}
