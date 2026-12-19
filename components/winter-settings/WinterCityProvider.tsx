'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { CITY_EVENT_LAYER, normalizeWinterCitySettings, WINTER_CITY_DEFAULTS, WINTER_CITY_SETTINGS_KEY, type CityEvent, type WinterCitySettings } from '@/lib/game/winter-city-settings';
import type { CityRuntime } from '../winter-master/map-environment/runtime';
import type { CityAudioMixer } from '../winter-master/map-audio/CityAudioMixer';

type CityController = { runtime: CityRuntime; audio: CityAudioMixer; busy: () => boolean };
type CityControls = {
  settings: WinterCitySettings;
  setSettings: Dispatch<SetStateAction<WinterCitySettings>>;
  connect: (controller: CityController) => () => void;
  trigger: (event: CityEvent) => boolean;
};
const noop = () => {};
const CityContext = createContext<CityControls>({ settings: WINTER_CITY_DEFAULTS, setSettings: noop, connect: () => noop, trigger: () => false });
export const useWinterCity = () => useContext(CityContext);

export function WinterCityProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(WINTER_CITY_DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const controller = useRef<CityController | null>(null);
  const lastTrigger = useRef<Record<CityEvent, number>>({ plaza: -Infinity, fireworks: -Infinity, stadium: -Infinity });
  useEffect(() => {
    try {
      const raw = localStorage.getItem(WINTER_CITY_SETTINGS_KEY);
      if (raw !== null) setSettings(normalizeWinterCitySettings(JSON.parse(raw)));
    } catch { /* Optional local setting. */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(WINTER_CITY_SETTINGS_KEY, JSON.stringify(normalizeWinterCitySettings(settings))); } catch { /* Not required to play. */ }
  }, [loaded, settings]);
  const connect = useCallback((next: CityController) => {
    controller.current = next;
    return () => { if (controller.current === next) controller.current = null; };
  }, []);
  const trigger = useCallback((event: CityEvent) => {
    const target = controller.current;
    const now = performance.now();
    const blocked = document.hidden || Boolean(document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], [data-christmas-cinema="true"]'));
    if (!target || blocked || target.busy() || now - lastTrigger.current[event] < 14_000 || target.runtime.stats.plazaShow || target.runtime.stats.fireworks || target.runtime.stats.lightShow) return false;
    lastTrigger.current[event] = now;
    const { runtime, audio } = target;
    const layer = CITY_EVENT_LAYER[event];
    runtime.settings.paused = false;
    runtime.settings.enabled = { ...runtime.settings.enabled, [layer]: true };
    setSettings(previous => ({ ...previous, paused: false, layers: { ...previous.layers, [layer]: true } }));
    switch (event) {
      case 'plaza': runtime.plazaShow(); audio.festiveBell(); break;
      case 'fireworks': runtime.fire(); break;
      case 'stadium': runtime.lightShow(); break;
    }
    return true;
  }, []);
  const value = useMemo(() => ({ settings, setSettings, connect, trigger }), [settings, connect, trigger]);
  return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}
