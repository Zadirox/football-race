export const DEFAULT_WINTER_MAP_ENABLED = true;
export const DEFAULT_WINTER_MAP_VOLUME = .12;

export function readWinterMapPlayback(enabled: string | null, volume: string | null) {
  const saved = volume?.trim() ? Number(volume) : Number.NaN;
  return {
    enabled: enabled === '0' ? false : enabled === '1' ? true : DEFAULT_WINTER_MAP_ENABLED,
    volume: Number.isFinite(saved) ? Math.min(1, Math.max(0, saved)) : DEFAULT_WINTER_MAP_VOLUME,
  };
}
