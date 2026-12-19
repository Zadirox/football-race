'use client';

import { useEffect, useState } from 'react';
import { ArrivalScene } from '@/components/winter-immersion/ArrivalScene';
import { WINTER_ARRIVAL_SHOTS, winterArrivalDisposition, type WinterArrivalAccess, type WinterArrivalEnd } from '@/components/winter-immersion/arrival-direction';
import { MapBoard } from '@/components/map/MapBoard';
import { WinterTerrain } from '@/components/map/WinterTerrain';
import { usePanZoom } from '@/components/map/usePanZoom';
import { winterCellPoint, winterPath } from '@/lib/game/winter-map-layout';
import type { CellView } from '@/lib/types';
import styles from './arrival-lab.module.css';

type Scenario = 'first' | 'visitor' | 'visited' | 'busy';

const outcomes: Record<WinterArrivalEnd, string> = {
  completed: 'Постановка завершена. Карта доступна.',
  skipped: 'Постановка пропущена. Карта доступна.',
  'reduced-motion': 'Показан сокращённый вариант. Карта доступна.',
  'art-unavailable': 'Постановка не загрузилась. Карта доступна.',
};

function fixtureAccess(scenario: Scenario): WinterArrivalAccess {
  if (scenario === 'visitor') return { kind: 'visitor' };
  if (scenario === 'visited') return { kind: 'already-visited' };
  return { kind: 'own-first-entry', entryId: 'qa-chapter-2-entry' };
}

export function ArrivalLab({ cells }: { cells: CellView[] }) {
  const panZoom = usePanZoom({ maxZoomRatio: 5.25 });
  const [presenting, setPresenting] = useState(false);
  const [scenario, setScenario] = useState<Scenario>('first');
  const [status, setStatus] = useState('');
  const [handledEntryId, setHandledEntryId] = useState<string>();
  const [previewOnly, setPreviewOnly] = useState(false);
  const [endReason, setEndReason] = useState<WinterArrivalEnd>();
  const [mapReady, setMapReady] = useState(false);
  const access = fixtureAccess(scenario);

  useEffect(() => {
    let active = true;
    const markReady = () => { if (active) setMapReady(true); };
    // Decode the same base terrain that is mounted underneath. If it is unavailable,
    // the still-usable board opens normally and the cinematic can independently fail open.
    const base = new Image();
    base.src = WINTER_ARRIVAL_SHOTS.map;
    void base.decode().then(markReady, markReady);
    const timer = window.setTimeout(markReady, 1_500);
    return () => { active = false; window.clearTimeout(timer); };
  }, []);

  function launch(replay: boolean) {
    if (presenting || !mapReady) return;
    if (!replay) {
      const action = winterArrivalDisposition(access, { busy: scenario === 'busy', targetReady: mapReady, handledEntryId });
      if (action !== 'play') {
        setStatus(action === 'defer'
          ? 'Показ отложен: игровое действие ещё не завершено.'
          : 'Постановка не запускается: это не новое собственное посещение.');
        return;
      }
    }
    setEndReason(undefined);
    setPreviewOnly(replay);
    setStatus('');
    setPresenting(true);
  }

  return (
    <main className={styles.fixture} data-arrival-fixture="" data-end-reason={endReason}>
      <div className="map-stage">
        <div
          ref={panZoom.viewportRef}
          className="map-viewport"
          aria-label="Зимняя столица. Перетаскивайте карту или изменяйте масштаб."
          tabIndex={0}
          onClickCapture={(event) => {
            if (panZoom.wasDrag()) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
        >
          <div ref={panZoom.canvasRef} className="map-canvas" style={{ visibility: 'hidden' }}>
            <WinterTerrain scale={panZoom.scale} />
            <MapBoard
              cells={cells}
              players={[]}
              onSelectPlayer={() => {}}
              selectedPlayerId={null}
              inverseScale={1 / Math.max(0.0001, panZoom.scale)}
              path={winterPath}
              pointForCell={winterCellPoint}
              chapterBoundary
            />
          </div>
        </div>
      </div>
      <section className={styles.panel} aria-label="Изолированный сценарий">
        <span className={styles.kicker}>Зимняя столица · проверка</span>
        <h1>Первое посещение</h1>
        <label className={styles.scenario}>Состояние
          <select value={scenario} onChange={(event) => {
            setScenario(event.currentTarget.value as Scenario);
            setStatus('');
          }}>
            <option value="first">Первый собственный вход</option>
            <option value="visitor">Карта открыта другим игроком</option>
            <option value="visited">Повторное посещение</option>
            <option value="busy">Игровое действие ещё идёт</option>
          </select>
        </label>
        <div className={styles.controls}>
          <button type="button" onClick={() => launch(false)} disabled={!mapReady}>Войти в главу</button>
          <button type="button" onClick={() => launch(true)} disabled={!mapReady}>Пересмотреть сцену</button>
        </div>
        {status && <p role="status">{status}</p>}
      </section>
      {presenting && <ArrivalScene onEnd={(reason) => {
        if (!previewOnly && access.kind === 'own-first-entry' && reason !== 'art-unavailable') {
          setHandledEntryId(access.entryId);
        }
        setPresenting(false);
        setEndReason(reason);
        setStatus(outcomes[reason]);
      }} />}
    </main>
  );
}
