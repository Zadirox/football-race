'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MasterServerTrialShell } from './trial-adapters/MasterServerTrialShell';
import { useRouter } from 'next/navigation';
import { discoverWinterTrialAction } from '@/lib/actions/winter-trials';
import { winterSecretHitPercent } from '../winter-master/easter-eggs/concealment';
import { GrinchTrial } from './GrinchTrial';

import { MasterOpeningReveal, type MasterOpeningAudioProps } from '../winter-scenes/MasterOpeningReveal';

type Stage = 'scene' | 'trial';

export function WinterGrinchEgg({ discovered, onReward, onRewardUnlocked, onHover, onSceneActive, muted, audioOutput, onMasterScene, blocked, onPresentation, onDiscovered }: MasterOpeningAudioProps & { discovered: boolean; onReward?: (text: string) => void; onRewardUnlocked?: () => void; onHover?: (hover: boolean) => void; onSceneActive?: (active: boolean) => void; onPresentation?: (open: boolean) => void; onDiscovered?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>('scene');
  const [isDiscovered, setIsDiscovered] = useState(discovered);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hotspot = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => { if (discovered) setIsDiscovered(true); }, [discovered]);
  useEffect(() => { if (open) { onPresentation?.(true); return () => onPresentation?.(false); } }, [open, onPresentation]);
  const close = useCallback(() => {
    setOpen(false);
    setStage('scene');
    setError(null);
    const focus = lastFocus.current;
    lastFocus.current = null;
    if (focus && focus.isConnected) focus.focus({ preventScroll: true });
  }, []);

  const activate = useCallback(async () => {
    if (busy || blocked || open) return;
    lastFocus.current = hotspot.current;
    setError(null);
    if (!isDiscovered) {
      setBusy(true);
      const result = await discoverWinterTrialAction({ trialId: 'grinch' }).catch(() => ({ ok: false as const, error: { message: 'Не удалось открыть находку. Попробуй ещё раз.' } }));
      setBusy(false);
      if (!result.ok) { setError(('error' in result && result.error?.message) || 'Не удалось открыть находку. Попробуй ещё раз.'); return; }
      setIsDiscovered(true);
      onDiscovered?.();
    }
    setStage('scene');
    setOpen(true);
  }, [blocked, busy, isDiscovered, onDiscovered, open]);

  const won = useCallback(() => {
    router.refresh();
    onReward?.('Рождество возвращено. Дело закрыто.');
    close();
  }, [close, onReward, router]);

  return (
    <>
      <div
        className="winter-egg winter-egg--grinch"
        data-discovered={isDiscovered || undefined}
        style={winterSecretHitPercent('grinch')}
      >
        <button
          ref={hotspot}
          type="button"
          className="winter-egg__hit"
          data-map-hotspot
          data-secret-trigger={isDiscovered ? 'grinch' : undefined}
          aria-label={isDiscovered ? 'Украденное Рождество' : 'Осмотреть сугроб'}
          aria-haspopup="dialog"
          onPointerEnter={() => onHover?.(true)}
          onPointerLeave={() => onHover?.(false)}
          onFocus={() => onHover?.(true)}
          onBlur={() => onHover?.(false)}
          onClick={() => void activate()}
        />
        {error && <span className="winter-egg__error" role="status">{error}</span>}
      </div>

      {open && stage === 'scene' && <MasterOpeningReveal id="grinch" origin={hotspot}
        muted={muted} audioOutput={audioOutput} onMasterScene={onMasterScene} onSceneActive={onSceneActive}
        onClose={close} onPlay={() => setStage('trial')} />}
      {open && stage === 'trial' && <MasterServerTrialShell id="grinch" title="Украденное Рождество" onClose={close}>
        <GrinchTrial onClose={close} onWon={won} onRewardUnlocked={onRewardUnlocked} muted={muted} />
      </MasterServerTrialShell>}
    </>
  );
}

