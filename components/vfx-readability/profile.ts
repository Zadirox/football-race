/** Optional visual pass. Omit for a legacy consumer. Zoom is the map's authored
 * magnification, not Camera.zoom (the city resizes its orthographic frustum). */
export type VfxReadability = Readonly<{ enabled: boolean; zoom: number }>;
export type VfxLodProfile = Readonly<{
  tier: 'far' | 'play' | 'close';
  far: number;
  detail: number;
  particleFactor: number;
  auraScale: number;
  glowFactor: number;
  arcAlphaFactor: number;
  secondaryFactor: number;
}>;

/**
 * Tunable map-VFX readability profile. These values shape the exclusive aura's
 * zoom adaptation; keep changes smooth and preserve original close-up detail.
 * Shmakadek/owner can tune numbers here without touching engine logic.
 */
export const MAP_AURA_READABILITY_TUNING = Object.freeze({
  minZoom: 0.85,
  maxZoom: 5.5,
  steps: 192,
  // Scale multiplier relative to token width (1.0 = same width as token).
  scaleFar: 0.92,
  scalePlay: 1.05,
  scaleClose: 1.15,
  // Hard protective cap relative to token width.
  maxScale: 1.18,
  // Glow/ring strength multiplier.
  glowFar: 0.52,
  glowPlay: 0.78,
  glowClose: 1.0,
  // Secondary ribbon/arc alpha multiplier.
  arcFar: 0.42,
  arcPlay: 0.68,
  arcClose: 0.92,
  // Secondary elements (extra gifts/ice/crown details) visibility factor.
  secondaryFar: 0.0,
  secondaryPlay: 0.55,
  secondaryClose: 1.0,
  // Particle budget factor (0 disables particles).
  particlesFar: 0.0,
  particlesPlay: 0.45,
  particlesClose: 1.0,
});

const unit = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = unit((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function describe(z: number): VfxLodProfile {
  const t = MAP_AURA_READABILITY_TUNING;
  const far = 1 - smooth(1.05, 3.55, z);
  const close = smooth(2.15, 4.76, z);
  const tier: VfxLodProfile['tier'] = z < 1.78 ? 'far' : z < 3.82 ? 'play' : 'close';
  const auraScale = Math.min(
    t.maxScale,
    lerp(lerp(t.scaleFar, t.scalePlay, smooth(1.0, 2.8, z)), t.scaleClose, close),
  );
  return Object.freeze({
    tier,
    far,
    detail: 0.28 + 0.72 * close,
    particleFactor: lerp(lerp(t.particlesFar, t.particlesPlay, smooth(1.1, 3.0, z)), t.particlesClose, close),
    auraScale,
    glowFactor: lerp(lerp(t.glowFar, t.glowPlay, smooth(1.1, 3.1, z)), t.glowClose, close),
    arcAlphaFactor: lerp(lerp(t.arcFar, t.arcPlay, smooth(1.1, 3.1, z)), t.arcClose, close),
    secondaryFactor: lerp(lerp(t.secondaryFar, t.secondaryPlay, smooth(1.2, 3.2, z)), t.secondaryClose, close),
  });
}
// Shared and allocation-free in the render loop, nearest spacing <.025u.
const track = Array.from({ length: MAP_AURA_READABILITY_TUNING.steps + 1 }, (_, i) =>
  describe(
    MAP_AURA_READABILITY_TUNING.minZoom +
      ((MAP_AURA_READABILITY_TUNING.maxZoom - MAP_AURA_READABILITY_TUNING.minZoom) * i) /
        MAP_AURA_READABILITY_TUNING.steps,
  ),
);
export function getVfxReadability(zoom: number): VfxLodProfile {
  const z = Number.isFinite(zoom) ? zoom : 1;
  const t = MAP_AURA_READABILITY_TUNING;
  return track[Math.round(unit((z - t.minZoom) / (t.maxZoom - t.minZoom)) * t.steps)]!;
}
