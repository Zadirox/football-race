'use client';

import dynamic from 'next/dynamic';
import { useEffect, useId, useRef, useState } from 'react';
import { dispatchTacticalFx } from './TacticalFxLayer';
import { TACTICAL_INVENTORY_CAPACITY, TACTICAL_ITEMS, TACTICAL_ITEM_IDS, type TacticalItem } from '@/lib/game/tactical-inventory';
import type { TacticalPresentation } from '@/lib/game/tactical-presentation';
import type { TacticalTransport } from '@/components/winter-tactics/use-tactical-presentation';
import type { SeasonSnapshot } from '@/lib/types';
import { TacticalRealPanel } from './TacticalRealPanel';
import { MapDockIcon } from './MapUtilityDock';
import dock from './map-utility-dock.module.css';
import { TacticalItemPreview } from './TacticalItemPreview';
import { createTacticalModelCache, tacticalModelUrl } from './tactical-model-cache';
import styles from './tactical-inventory.module.css';

const TacticalUseStage = dynamic(
  () => import('@/components/winter-tactics/TacticalUseStage').then((module) => module.TacticalUseStage),
  { ssr: false, loading: () => <p role="status">Открываем применение…</p> },
);

export function TacticalInventory({ inventories, players, usePresentation, real, mapDock }: {
  mapDock?: boolean;
  inventories: NonNullable<SeasonSnapshot['tacticalInventories']>;
  players: SeasonSnapshot['players'];
  /** Optional future authoritative application adapter. Normal map omits it.
   * Local fixtures supply it only from the guarded QA route. */
  usePresentation?: { view: TacticalPresentation; submit: TacticalTransport };
  real?: {
    myProfileId: string;
    myEffects: string[];
    tacticalState: NonNullable<SeasonSnapshot['tacticalState']>;
    onToggleAutoShield: (enabled: boolean) => Promise<void>;
    onUseCleanse: (effectCode: string) => Promise<void>;
    onUseTrip: (targetProfileId: string) => Promise<void>;
  };
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const applyButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const [applying, setApplying] = useState<TacticalItem | null>(null);
  const [pickedPlayer, setPickedPlayer] = useState('');
  const [pickedItem, setPickedItem] = useState<TacticalItem | null>(null);
  const [opened, setOpened] = useState(false);
  const [modelCache] = useState(createTacticalModelCache);
  useEffect(() => () => modelCache.clear(), [modelCache]);
  const previewIntent = (item: TacticalItem) => ({
    onPointerEnter: (event: React.PointerEvent<HTMLButtonElement>) => { if (event.pointerType === 'mouse') modelCache.intent(tacticalModelUrl(item)); },
    onPointerLeave: modelCache.cancelIntent,
    onFocus: (event: React.FocusEvent<HTMLButtonElement>) => { if (event.currentTarget.matches(':focus-visible')) modelCache.intent(tacticalModelUrl(item)); },
    onBlur: modelCache.cancelIntent,
  });
  const player = players.find(({ profileId }) => profileId === pickedPlayer) ?? players.find(({ isMe }) => isMe) ?? players[0];
  const held = inventories[player?.profileId ?? ''] ?? [];
  const seenNotices = useRef<{ profileId: string; ids: Set<string> } | null>(null);

  useEffect(() => {
    if (!real) return;
    const profileId = real.myProfileId;
    const notices = real.tacticalState.notifications;
    const previous = seenNotices.current;
    const ids = new Set(notices.map((notice) => notice.id));
    if (previous?.profileId === profileId) {
      // Only a new authoritative receipt can trigger a pulse. A passive effect
      // expiring after a move is not a successful use of «Очищение».
      for (const notice of notices) {
        if (previous.ids.has(notice.id)) continue;
        if (notice.item === 'shield' && notice.kind === 'auto_shield') {
          dispatchTacticalFx({ type: 'shield_spent', profileId });
        } else if (notice.item === 'cleanse' && notice.kind === 'cleanse_self') {
          dispatchTacticalFx({ type: 'effect_cleansed', profileId });
        }
      }
      // Retain already seen IDs across interleaved snapshots without indefinite growth.
      for (const id of previous.ids) {
        if (ids.size >= 80) break;
        ids.add(id);
      }
    }
    seenNotices.current = { profileId, ids };
  }, [real?.tacticalState.notifications, real?.myProfileId]);
  const selected = pickedItem ?? held[0];
  const selectedCount = selected ? held.filter((item) => item === selected).length : 0;
  const canUse = Boolean(selected && selectedCount && player?.isMe && player.role !== 'spectator'
    && usePresentation && usePresentation.view.sequences[selected].kind !== 'unavailable');
  const useStage = applying && usePresentation && player?.isMe && player.role !== 'spectator';
  // If a server refresh consumes the last copy, keep the mounted result scene
  // intact. Only the next selection is unavailable; we do not infer a result.
  const stageView: TacticalPresentation | undefined = applying && usePresentation && !held.includes(applying)
    ? { ...usePresentation.view, sequences: { ...usePresentation.view.sequences,
      [applying]: { kind: 'unavailable', message: 'В инвентаре больше нет этого предмета.' },
    } }
    : usePresentation?.view;
  const finishUse = () => {
    setApplying(null);
    window.requestAnimationFrame(() => applyButton.current?.focus());
  };

  return <>
    <button type="button" className={mapDock ? dock.action : "btn btn--ghost"} aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal();
      setOpened(true);
    }}>{mapDock && <MapDockIcon kind="tactics"/>}<span>Тактика</span></button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={title} onClose={() => {
      setApplying(null);
      setPickedItem(null);
      setOpened(false);
      modelCache.clear();
    }}>
      <header className={styles.header}>
        <div><p>{usePresentation?.view.source === 'local-preview' ? 'ЗИМНЯЯ СТОЛИЦА · ЛОКАЛЬНЫЙ МАКЕТ' : 'ЗИМНЯЯ СТОЛИЦА'}</p><h2 id={title}>Тактический инвентарь</h2></div>
        <form method="dialog"><button autoFocus type="submit">Закрыть</button></form>
      </header>
      {useStage && usePresentation && stageView && applying ? <section aria-label="Применение выбранного предмета">
        <button ref={backButton} type="button" className={styles.backToRack} onClick={finishUse}>К инвентарю</button>
        <TacticalUseStage key={applying} entryItem={applying} view={stageView} submit={usePresentation.submit} />
      </section> : <div className={styles.layout}>
        <section className={styles.rack} aria-label="Предметы игрока">
          <label className={styles.player}>
            <span>Игрок</span>
            <select value={player?.profileId ?? ''} disabled={!players.length} onChange={(event) => {
              setPickedPlayer(event.currentTarget.value);
              setPickedItem(null);
            }}>
              {!players.length && <option value="">Нет участников</option>}
              {players.map(({ profileId, nickname }) => <option key={profileId} value={profileId}>{nickname}</option>)}
            </select>
          </label>
          <p role="status" className={styles.capacity}>Занято <strong>{held.length} из {TACTICAL_INVENTORY_CAPACITY}</strong></p>
          {/* The snapshot gives ordered items, not their persisted slot numbers.
              This tray presents occupied capacity, not storage indexes. */}
          <ol className={styles.slots} aria-label="Места в инвентаре">
            {Array.from({ length: TACTICAL_INVENTORY_CAPACITY }, (_, index) => {
              const item = held[index];
              return <li key={index}>
                {item ? <button type="button" aria-pressed={item === selected} aria-label={`Предмет ${index + 1}: ${TACTICAL_ITEMS[item].label}`}
                  {...previewIntent(item)} onClick={() => setPickedItem(item)}><span aria-hidden="true">0{index + 1}</span>{TACTICAL_ITEMS[item].label}</button>
                  : <div className={styles.emptySlot}><span aria-hidden="true">0{index + 1}</span>Свободно</div>}
              </li>;
            })}
          </ol>
          <p className={styles.catalogLabel}>Образцы тактики</p>
          <div className={styles.catalog} role="group" aria-label="Образцы тактики">
            {TACTICAL_ITEM_IDS.map((id) => {
              const count = held.filter((item) => item === id).length;
              return <button type="button" key={id} aria-pressed={id === selected} {...previewIntent(id)} onClick={() => setPickedItem(id)}>
                <span>{TACTICAL_ITEMS[id].label}</span><small>{count ? `×${count}` : 'Образец'}</small>
              </button>;
            })}
          </div>
        </section>

        <section aria-label="Предпросмотр предмета" className={styles.detail}>
          {selected ? <>
            <div className={styles.summary}>
              <p>{selectedCount ? `В инвентаре игрока · ×${selectedCount}` : 'Образец · у игрока нет'}</p>
              <h3>{TACTICAL_ITEMS[selected].label}</h3>
            </div>
            {opened && <TacticalItemPreview item={selected} modelCache={modelCache} />}
            <p className={styles.description}>{TACTICAL_ITEMS[selected].description}</p>
            {canUse && <button type="button" ref={applyButton} onClick={() => {
              setApplying(selected);
              window.requestAnimationFrame(() => backButton.current?.focus());
            }}>{usePresentation?.view.source === 'local-preview' ? 'Проверить применение' : 'Подготовить применение'}</button>}
            {player?.isMe && selectedCount > 0 && !usePresentation && !real && <p className={styles.description}>Сейчас предмет можно только осмотреть. Применение в этой игре недоступно.</p>}
          </> : <div className={styles.emptyPreview}>
            <h3>Инвентарь пуст</h3>
            <p>Выбери образец, чтобы посмотреть предмет. История остаётся доступна.</p>
          </div>}
          {real && player?.isMe && <TacticalRealPanel
            selected={selected ?? null}
            selectedCount={selectedCount}
            isMine
            myProfileId={real.myProfileId}
            myEffects={real.myEffects}
            players={players}
            tacticalState={real.tacticalState}
            onToggleAutoShield={real.onToggleAutoShield}
            onUseCleanse={real.onUseCleanse}
            onUseTrip={async (targetProfileId) => {
              await real.onUseTrip(targetProfileId);
              dispatchTacticalFx({ type: 'trip_penalty', targetProfileId });
            }}
          />}
        </section>
      </div>}
    </dialog>
  </>;
}
