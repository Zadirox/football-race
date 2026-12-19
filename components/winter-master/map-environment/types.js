export const CATEGORY = ['snow', 'station', 'stadium', 'plaza', 'park', 'market', 'river', 'districts', 'traffic', 'events'];
// All groups have identity transforms; normalization helper point(u,v,h) maps to world x/y/z.
// World is 20x10 centered at origin, Y up. Camera at +Y, up [0,0,-1].
// Layer mesh heights 0.012..0.11, effects above JPEG but below cosmetic tokens at .16.
// Particle demand is ceiling; emit <= f.budget and return exact active visible particle count.
// No world color capture; a river mask may locally sample optional `map` texture.
