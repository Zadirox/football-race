'use client';

import { useCallback, useId, useState, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import { WINTER_MODEL_CATALOG, winterModelUrl, type WinterModelCategory } from './catalog';
import { WINTER_EFFECT_CATALOG, type WinterEffectFamily } from './effects';
import { GAME_MODEL_CATALOG, GAME_MODEL_GROUPS, type GameModelCategory, type ModelClip, type ModelPlayback } from './game-models';
import type { Pose } from './ModelStage';
import { DiceSoundSample } from './DiceSoundSample';
import styles from './winter-cosmetics.module.css';

const ModelStage = dynamic(() => import('./ModelStage'), { ssr: false });
const EffectStage = dynamic(() => import('./EffectStage'), { ssr: false });
const LENSES = [['studio', 'Витрина'], ['front', 'Спереди'], ['top', 'Сверху']] as const;
const CATEGORIES = [['tokens', 'Фишки'], ['dice', 'Кубики'], ['auras', 'Ауры'], ['trails', 'Трейлы']] as const;
type GalleryCategory = WinterModelCategory | WinterEffectFamily | GameModelCategory;
const isGameModel = (category: GalleryCategory): category is GameModelCategory => Object.hasOwn(GAME_MODEL_CATALOG, category);
const CLIP_LABELS: Record<string, string> = { unlock: 'Клип: отпереть', open: 'Клип: открыть', close: 'Клип: закрыть' };
const isEffect = (category: GalleryCategory): category is WinterEffectFamily => category === 'auras' || category === 'trails';

/**
 * Visual-only Master trophy gallery. Mount in a QA route or read-only showcase.
 * It has no grant, loadout, unlock, rarity or ownership authority.
 */
export function WinterCosmeticGallery({ initialCategory = 'tokens', muted = false }: { initialCategory?: GalleryCategory; muted?: boolean }) {
  const titleId = useId();
  const [{ category, index, request }, setSelection] = useState<{ category: GalleryCategory; index: number; request: number }>({ category: initialCategory, index: 0, request: 0 });
  const [pose, setPose] = useState<Pose>('studio');
  const [movie, setMovie] = useState<{ request: number; playback: ModelPlayback }>();
  const [clips, setClips] = useState<{ request: number; clips: readonly ModelClip[] }>();
  const [stamp, setStamp] = useState(0);
  const [rareSignal, setRareSignal] = useState(0);
  const [moving, setMoving] = useState(false);
  const [stageVersion, setStageVersion] = useState(0);
  const [status, setStatus] = useState<{ request: number; phase: 'ready' | 'error' }>();
  const entries = isEffect(category) ? WINTER_EFFECT_CATALOG[category] : isGameModel(category) ? GAME_MODEL_CATALOG[category] : WINTER_MODEL_CATALOG[category];
  const item = entries[index] ?? entries[0];
  const select = (nextCategory: GalleryCategory, nextIndex: number) => {
    if (category !== nextCategory) setMoving(false);
    setSelection((previous) => previous.category === nextCategory && previous.index === nextIndex ? previous
      : { category: nextCategory, index: nextIndex, request: previous.request + 1 });
  };
  const retry = () => {
    setSelection((previous) => ({ ...previous, request: previous.request + 1 }));
    setStageVersion((previous) => previous + 1);
  };
  const ready = useCallback(() => setStatus({ request, phase: 'ready' }), [request]);
  const error = useCallback(() => setStatus({ request, phase: 'error' }), [request]);
  const foundClips = useCallback((list: readonly ModelClip[]) => setClips({ request, clips: list }), [request]);
  const displayedClips = clips?.request === request ? clips.clips : [];
  const phase = status?.request === request ? status.phase : 'loading';

  return (
    <section className={styles.vault} aria-labelledby={titleId} style={{ '--item-ink': item.ink } as CSSProperties}>
      <header className={styles['vault-heading']}>
        <div><p>ЗИМНЯЯ СТОЛИЦА · ВИТРИНА</p><h2 id={titleId}>Хранилище трофеев</h2></div>
      </header>
      <div className={styles['vault-layout']}>
        <div className={styles['vault-stage']} role="group" aria-label={`${isEffect(category) ? 'Эффект' : '3D-модель'}: ${item.label}`} data-model-status={phase}>
          {isEffect(category) && 'id' in item && (
            <EffectStage key={stageVersion} family={category} id={item.id} moving={moving} rareSignal={rareSignal} onReady={ready} onError={error} />
          )}
          {'url' in item && (
            <ModelStage key={stageVersion} url={item.url} {...{ pose, stamp, request }} ink={item.ink} onReady={ready} onError={error}
              trophyFinish={false} onClips={foundClips} playback={movie?.request === request ? movie.playback : undefined} />
          )}
          {!isEffect(category) && !isGameModel(category) && 'file' in item && (
            <ModelStage key={stageVersion} url={winterModelUrl(category, item)} {...{ pose, stamp, request }} ink={item.ink} onReady={ready} onError={error} />
          )}
          {phase !== 'ready' && <div className={styles['vault-status']}>
            <span role="status">{phase === 'error' ? 'Не удалось открыть предпросмотр' : 'Загрузка предпросмотра…'}</span>
            {phase === 'error' && <button type="button" onClick={retry}>Повторить загрузку</button>}
          </div>}
          <div className={styles['vault-lens']} role="group" aria-label={isEffect(category) ? 'Движение фишки' : 'Ракурс'}>
            {isEffect(category) ? <>
              <button type="button" aria-pressed={moving} onClick={() => setMoving((value) => !value)}>Движение фишки</button>
              {'id' in item && item.id === 'christmas-thief' && <button type="button" onClick={() => setRareSignal((value) => value + 1)}>Особый эффект</button>}
            </>
              : LENSES.map(([mode, label]) => <button key={mode} type="button" aria-pressed={pose === mode}
                onClick={() => { setPose(mode); setStamp((value) => value + 1); }}>{label}</button>)}
          </div>
        </div>
        <section className={styles['vault-shelf']} aria-label="Образцы">
          <div className={styles['vault-groups']} role="group" aria-label="Каталог">
            {CATEGORIES.map(([kind, label]) => <button type="button" key={kind} aria-pressed={category === kind}
              onClick={() => select(kind, 0)}>{label}</button>)}
            <button type="button" aria-pressed={isGameModel(category)} onClick={() => { if (!isGameModel(category)) select('ordinary', 0); }}>Модели игры</button>
          </div>
          {isGameModel(category) && <div className={styles['vault-model-groups']} role="group" aria-label="Модели игры">
            {GAME_MODEL_GROUPS.map(([kind, label]) => <button type="button" key={kind} aria-pressed={category === kind}
              onClick={() => select(kind, 0)}>{label}</button>)}
          </div>}
          <div className={styles['vault-selection']}><span className={styles['vault-rarity']}>Предпросмотр</span><h2>{item.label}</h2></div>
          <div className={styles['vault-items']} role="group" aria-label={isEffect(category) ? 'Доступные эффекты' : 'Доступные модели'}>
            {entries.map((entry, itemIndex) => <button type="button" key={'file' in entry ? entry.file : 'url' in entry ? entry.url : entry.id} aria-pressed={itemIndex === index}
              onClick={() => select(category, itemIndex)}><span aria-hidden="true">0{itemIndex + 1}</span> {entry.label}</button>)}
          </div>
          {isGameModel(category) && displayedClips.length > 0 && <div className={styles['vault-model-groups']} role="group" aria-label="Встроенные анимации">
            {displayedClips.map((clip) => <button type="button" key={clip.name}
              onClick={() => setMovie((current) => ({ request, playback: { name: clip.name, seq: (current?.playback.seq ?? 0) + 1 } }))}>
              {CLIP_LABELS[clip.name] ?? clip.name}
            </button>)}
          </div>}
          {'id' in item && item.id === 'christmas-thief' && <p className={styles['vault-note']}>Награда за восемь побед. Предпросмотр её не открывает.</p>}
          {'sound' in item && <DiceSoundSample key={item.file} entry={item} muted={muted} />}
          <p className={styles['vault-note']}><strong>Только просмотр.</strong>{isEffect(category)
            ? category === 'trails' ? ' Включи движение фишки, чтобы увидеть след.' : ' Ауру можно посмотреть на месте и в движении.'
            : isGameModel(category) ? ' Можно покрутить модель и посмотреть её встроенные клипы. Пак не расходуется и ничего не выдаётся.'
            : ' Потяни модель для вращения, прокрути для зума.'}</p>
        </section>
      </div>
    </section>
  );
}
