export const SECRET_WISH_CUES=['paper','seal','transition','recipient','chimes','fireworks','icons','transfer','jackpot','jackpot-major','jackpot-land','jackpot-music-7','jackpot-music-10','jackpot-music-13','gold','collection','miracle','sender','finale','voice-midnight','voice-post','voice-wait','new-year-show','new-year-train'] as const;
const names = new Set<string>(['post-letter-music', ...SECRET_WISH_CUES]);

export function secretWishAudioLocation(base: string, asset: string): URL | null {
  const match = /^([a-z0-9-]+)\.(ogg|m4a|mp3)$/.exec(asset);
  if (!match || !names.has(match[1]!)) return null;
  if (match[2]==='mp3' && match[1]!=='post-letter-music' && match[1]!=='new-year-train') return null;
  try {
    const url = new URL(base);
    if (url.protocol!=='https:' || url.username || url.password || url.search || url.hash) return null;
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/${asset}`;
    return url;
  } catch {
    return null;
  }
}
