'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import dynamic from 'next/dynamic';
import type { CityAudioMixer } from '../winter-master/map-audio/CityAudioMixer';
import type { WinterMotionView } from "../winter-motion/WinterRouteContact";
import type { WinterMapCosmeticActor } from '../winter-cosmetics/WinterMapCosmetics';
import type { PlayerView } from '@/lib/types';
import type { MapTransform } from '../map/usePanZoom';
import type { ResidentMeetingSchedule } from '../winter-friends/meeting-schedule';
import type { ResidentFocus } from '../winter-friends/ResidentsHUD';
import type { EggId } from '../winter-master/easter-eggs/achievement';
import type { MasterCityCue } from '../winter-scenes/MasterOpeningReveal';
import { WinterSecretCollection } from '../winter-scenes/WinterSecretCollection';
import { useRouter } from 'next/navigation';
import { acquireThiefFirstView } from '../christmas-thief/first-view';
import { SECRET_HUNTER_ID } from '@/lib/game/winter-trials';
import { getMyAchievementsStateAction, markMyAchievementUnlocksSeenAction } from '@/lib/actions/achievements';

const ChristmasThiefCinema = dynamic(
  () => import('../christmas-thief/ChristmasThiefCinema').then((module) => module.ChristmasThiefCinema),
  { ssr: false },
);
import { GIFT_VARIANTS } from '../winter-scenes/Stories';
import { DecorativeMasterEggs } from '../winter-scenes/DecorativeMasterEggs';
import type { EggActivation } from '../winter-master/easter-eggs/types';
import type { WinterSceneControls, WinterEggId } from './WinterEggOverlay';
import { MasterTrialHotspot } from './trial-adapters/MasterTrialHotspot';
import { MagicCoreHotspot } from './trial-adapters/MagicCoreHotspot';
import { MasterModuleTrial } from './trial-adapters/MasterModuleTrial';
import { WinterGrinchEgg } from './WinterGrinchEgg';
import { WinterSnowmanEgg } from './WinterSnowmanEgg';

const giftArtworkPreference = 'footballrace:live-environment:collection:last-gift:v37';
const validGiftArtwork = (value: string): boolean => (GIFT_VARIANTS as readonly string[]).includes(value);

const WinterEggOverlay = dynamic(
  () => import('./WinterEggOverlay').then((m) => m.WinterEggOverlay),
  { ssr: false },
);

export function WinterEggsLayer({ discoveries, transform, muted, moving, routeMotion, equippedAuras, cosmetics, onMixer, onReward, visualTrialQA, secretCollectionRequest, secretCollectionReturnRef, onFocusWinterResidentPoint, residentMeetingSchedule }: {
  discoveries?: string[];
  visualTrialQA?: boolean;
  secretCollectionRequest?: number;
  secretCollectionReturnRef?: RefObject<HTMLButtonElement | null>;
  onFocusWinterResidentPoint?: ResidentFocus;
  residentMeetingSchedule?: ResidentMeetingSchedule;
  transform: RefObject<MapTransform>;
  muted: boolean;
  moving: boolean;
  routeMotion?: WinterMotionView;
  equippedAuras: readonly PlayerView[];
  cosmetics: readonly WinterMapCosmeticActor[];
  onMixer: (mixer: CityAudioMixer | null) => void;
  onReward?: (text: string) => void;
}) {
  const [hoveredEgg, setHoveredEgg] = useState<WinterEggId | null>(null);
  const router = useRouter();
  const firstView = useRef<(() => void) | null>(null);
  const closingReward = useRef(false);
  const [rewardCinemaOpen, setRewardCinemaOpen] = useState(false);
  const [rewardCinemaPending, setRewardCinemaPending] = useState(false);
  const [decorativeScene, setDecorativeScene] = useState<EggActivation | null>(null);
  const [moduleTrial, setModuleTrial] = useState<'gift' | 'fan' | 'passenger' | 'manholeUltra' | null>(null);
  const controls = useRef<WinterSceneControls | null>(null);
  const receive = useCallback((value: WinterSceneControls | null) => { controls.current = value; onMixer(value?.mixer ?? null); }, [onMixer]);
  const playStadium = useCallback(() => controls.current?.stadium(), []);
  const getWarehouseAudioHost = useCallback(() => controls.current?.mixer?.getTrialAudioHost() ?? null, []);
  const audioOutput = useCallback(() => controls.current?.audioOutput() ?? null, []);
  const [presentation, setPresentation] = useState<EggId | 'decorative' | null>(null);
  const [discoveredHere, setDiscoveredHere] = useState<readonly string[]>([]);
  const [lastGiftVariant, setLastGiftVariant] = useState<string>();
  const known = useMemo(() => [...new Set([...(discoveries ?? []), ...discoveredHere])], [discoveries, discoveredHere]);
  const giftIsKnown = known.includes('gift');
  useEffect(() => {
    if (!giftIsKnown) return;
    try {
      const file = localStorage.getItem(giftArtworkPreference);
      if (file && validGiftArtwork(file)) setLastGiftVariant(file);
    } catch { /* A local choice of art is optional and contains no progress. */ }
  }, [giftIsKnown]);
  const rememberGift = useCallback((variant: string) => {
    if (!validGiftArtwork(variant)) return;
    setLastGiftVariant(variant);
    try { localStorage.setItem(giftArtworkPreference, variant); } catch { /* optional visual preference */ }
  }, []);
  const sceneRef = useRef<EggActivation | null>(null);
  const replayUntil = useRef(new Map<string, number>());
  const updateScene = useCallback((owner: EggId | 'decorative', scene: EggActivation | null) => {
    const old = sceneRef.current;
    if (!scene && old) {
      const current = old.definition.id;
      const owns = owner === current || (owner === 'decorative' && ['gift', 'fan', 'passenger', 'manholeUltra'].includes(current));
      if (!owns) return;
      replayUntil.current.set(current, performance.now() + old.definition.cooldown * 1000);
    }
    sceneRef.current = scene;
    setDecorativeScene(scene);
  }, []);
  const markDiscovered = useCallback((id: string) => setDiscoveredHere(old => old.includes(id) ? old : [...old, id]), []);
  const markPresented = useCallback((id: EggId | 'decorative', open: boolean) => {
    setPresentation(old => open ? id : old === id ? null : old);
  }, []);
  const hover = useCallback((egg: WinterEggId, entered: boolean) => {
    setHoveredEgg((current) => entered ? egg : current === egg ? null : current);
  }, []);
  const grinchHover = useCallback((value: boolean) => hover('grinch', value), [hover]);
  const snowmanHover = useCallback((value: boolean) => hover('snowman', value), [hover]);
  const magicHover = useCallback((value: boolean) => hover('magic', value), [hover]);
  const santaHover = useCallback((value: boolean) => hover('chimneySanta', value), [hover]);
  const grinchScene = useCallback((scene: EggActivation | null) => updateScene('grinch', scene), [updateScene]);
  const snowmanScene = useCallback((scene: EggActivation | null) => updateScene('snowman', scene), [updateScene]);
  const magicScene = useCallback((scene: EggActivation | null) => updateScene('magic', scene), [updateScene]);
  const santaScene = useCallback((scene: EggActivation | null) => updateScene('chimneySanta', scene), [updateScene]);
  const decorative = useCallback((scene: EggActivation | null) => updateScene('decorative', scene), [updateScene]);
  const grinchOpen = useCallback((open: boolean) => markPresented('grinch', open), [markPresented]);
  const snowmanOpen = useCallback((open: boolean) => markPresented('snowman', open), [markPresented]);
  const magicOpen = useCallback((open: boolean) => markPresented('magic', open), [markPresented]);
  const santaOpen = useCallback((open: boolean) => markPresented('chimneySanta', open), [markPresented]);
  const decorativeOpen = useCallback((open: boolean) => markPresented('decorative', open), [markPresented]);
  const grinchFound = useCallback(() => markDiscovered('grinch'), [markDiscovered]);
  const snowmanFound = useCallback(() => markDiscovered('snowman'), [markDiscovered]);
  const magicFound = useCallback(() => markDiscovered('magic'), [markDiscovered]);
  const santaFound = useCallback(() => markDiscovered('chimneySanta'), [markDiscovered]);
  const cue = useCallback((event: MasterCityCue) => {
    if (controls.current?.cue) controls.current.cue(event);
    else if (event === 'stadium') playStadium();
  }, [playStadium]);
  const rewardUnlocked = useCallback(() => {
    // Open only after the trial result screen closes.
    setRewardCinemaPending(true);
  }, []);
  const closeRewardCinema = useCallback(async (personalize = false) => {
    if (closingReward.current) return;
    closingReward.current = true;
    setRewardCinemaOpen(false);
    const release = firstView.current;
    firstView.current = null;
    try {
      const state = await getMyAchievementsStateAction();
      const grant = state.recentGrants.find(item => item.achievementId === SECRET_HUNTER_ID && item.tier === 'diamond');
      if (grant && !grant.seenAt) await markMyAchievementUnlocksSeenAction([grant.id]);
    } catch { /* The server retains pending if acknowledgement is unavailable. */ }
    finally {
      release?.();
      closingReward.current = false;
      if (personalize) router.push('/personalization');
    }
  }, [router]);
  useEffect(() => () => { firstView.current?.(); firstView.current = null; }, []);
  const blocked = Boolean(presentation || decorativeScene || rewardCinemaOpen || rewardCinemaPending || moduleTrial);

  useEffect(() => {
    if (!rewardCinemaPending || presentation || decorativeScene || rewardCinemaOpen) return;
    let cancelled = false;
    let retry: number | null = null;
    const tryOpen = async () => {
      const release = await acquireThiefFirstView();
      if (cancelled || !release) { release?.(); return; }
      if (firstView.current) { release(); return; }
      firstView.current = release;
      setRewardCinemaPending(false);
      setRewardCinemaOpen(true);
    };
    void tryOpen();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'footballrace:secret-hunter:first-view:v1' || event.newValue) return;
      if (cancelled || firstView.current) return;
      retry = window.setTimeout(() => { void tryOpen(); }, 150);
    };
    window.addEventListener('storage', onStorage);
    return () => { cancelled = true; window.removeEventListener('storage', onStorage); if (retry) window.clearTimeout(retry); };
  }, [rewardCinemaPending, presentation, decorativeScene, rewardCinemaOpen]);
  const replayRemaining = useCallback((id: EggId) => Math.max(0, Math.ceil(((replayUntil.current.get(id) ?? 0) - performance.now()) / 1000)), []);
  const replay = useCallback((id: EggId) => {
    if (!known.includes(id) || blocked || replayRemaining(id)) return false;
    const target = document.querySelector<HTMLButtonElement>(`[data-secret-trigger="${id}"]`);
    if (!target || target.disabled) return false;
    target.focus({ preventScroll: true });
    target.click();
    return true;
  }, [blocked, known, replayRemaining]);

  return (
    <>
      <WinterEggOverlay transform={transform} muted={muted} equippedAuras={equippedAuras} cosmetics={cosmetics} routeMotion={routeMotion} decorativeScene={decorativeScene} onSceneControls={receive} activeEgg={null} hoveredEgg={hoveredEgg} activeStartedAt={0} residentMovementBlocked={moving}
        onFocusWinterResidentPoint={onFocusWinterResidentPoint} residentMeetingSchedule={residentMeetingSchedule} />
      {discoveries && <>
        <DecorativeMasterEggs visualTrialQA={visualTrialQA} discoveries={known} moving={moving} muted={muted} busy={blocked} onScene={decorative} onPresentation={decorativeOpen} onDiscovered={markDiscovered} onGiftVariant={rememberGift} onHover={setHoveredEgg} onStadium={playStadium} audioOutput={audioOutput} onStartTrial={(id) => { setModuleTrial(id); }} />
        {moduleTrial && <MasterModuleTrial id={moduleTrial} open={!!moduleTrial} muted={muted} getWarehouseAudioHost={getWarehouseAudioHost} onClose={() => setModuleTrial(null)} onReward={onReward} onRewardUnlocked={rewardUnlocked} />}
        <WinterGrinchEgg discovered={known.includes('grinch')} onPresentation={grinchOpen} onDiscovered={grinchFound} onReward={onReward} onRewardUnlocked={rewardUnlocked} onHover={grinchHover} onMasterScene={grinchScene} muted={muted} audioOutput={audioOutput} blocked={blocked} />
        <WinterSnowmanEgg discovered={known.includes('snowman')} onPresentation={snowmanOpen} onDiscovered={snowmanFound} onReward={onReward} onRewardUnlocked={rewardUnlocked} onHover={snowmanHover} onMasterScene={snowmanScene} muted={muted} audioOutput={audioOutput} blocked={blocked} />
        <MagicCoreHotspot getAudioHost={getWarehouseAudioHost} discovered={known.includes('magic')} onPresentation={magicOpen} onDiscovered={magicFound} muted={muted} onReward={onReward} onRewardUnlocked={rewardUnlocked} onHover={magicHover} onMasterScene={magicScene} audioOutput={audioOutput} onCue={cue} blocked={blocked} />
        <MasterTrialHotspot id="chimneySanta" discovered={known.includes('chimneySanta')} onPresentation={santaOpen} onDiscovered={santaFound} muted={muted} onReward={onReward} onRewardUnlocked={rewardUnlocked} onHover={santaHover} onMasterScene={santaScene} audioOutput={audioOutput} blocked={blocked} />
        <WinterSecretCollection request={secretCollectionRequest} returnFocus={secretCollectionReturnRef} discovered={known} busy={blocked}
          onReplay={replay} replayRemaining={replayRemaining} lastGiftVariant={lastGiftVariant} />
        {rewardCinemaOpen && <ChristmasThiefCinema muted={muted} onContinue={() => void closeRewardCinema()} onPersonalize={() => void closeRewardCinema(true)} />}
      </>}
    </>
  );
}
