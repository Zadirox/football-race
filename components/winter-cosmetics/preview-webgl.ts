'use client';

import { useEffect, useState } from 'react';

/** Canvas fallback children mount even when Three can draw; they are not a
 * capability signal. Use a short-lived real probe, never the active renderer. */
export function usePreviewWebGL(onUnavailable: () => void) {
  const [capable, setCapable] = useState<boolean>();
  useEffect(() => {
    const probe = document.createElement('canvas');
    try {
      const gl = probe.getContext('webgl2');
      setCapable(Boolean(gl && !gl.isContextLost()));
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { setCapable(false); }
  }, []);
  useEffect(() => { if (capable === false) onUnavailable(); }, [capable, onUnavailable]);
  return capable === true;
}
