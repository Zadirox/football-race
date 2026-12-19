export const deferredWinterTrials = ['gift', 'fan', 'passenger', 'manholeUltra'] as const;
export type DeferredWinterTrial = (typeof deferredWinterTrials)[number];
export function isDeferredWinterTrial(raw: unknown): raw is DeferredWinterTrial {
  return typeof raw === 'string' && (deferredWinterTrials as readonly string[]).includes(raw);
}
