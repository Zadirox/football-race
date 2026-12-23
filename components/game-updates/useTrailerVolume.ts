import { useEffect, type RefObject } from 'react';

const preference = 'fr:line-of-field:volume:v1';

export function useTrailerVolume(ref: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let initial = 0.5;
    try {
      const saved = localStorage.getItem(preference);
      if (saved?.trim() && Number(saved) >= 0 && Number(saved) <= 1) initial = Number(saved);
    } catch { /* Storage can be disabled. */ }
    try { video.volume = initial; } catch { /* System volume only, e.g. iOS. */ }
    let last = video.volume;
    const remember = () => {
      // Muting also fires volumechange. Do not overwrite a preference on system-only devices.
      if (video.volume === last) return;
      last = video.volume;
      try { localStorage.setItem(preference, String(last)); } catch { /* Session only. */ }
    };
    video.addEventListener('volumechange', remember);
    return () => {
      video.removeEventListener('volumechange', remember);
      video.pause();
      video.muted = true;
    };
  }, [ref]);
}
