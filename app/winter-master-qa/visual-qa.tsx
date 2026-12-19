'use client';

import { useEffect, useRef, useState } from 'react';
import { WinterCosmeticGallery } from '@/components/winter-cosmetics/WinterCosmeticGallery';
import type { DeferredWinterTrial } from '@/lib/game/winter-presentation-scope';
import { createVisualPractice, type CreateMasterService, type PracticeScenario, type PracticeTrialId } from './practice-scope';
import styles from './visual-qa.module.css';

const priority = [
  { id: 'gift', number: '03', title: 'Ебучий автомат', art: 'v692/claw', brief: 'Игрушки в витрине. Семь захватов, чтобы достать пять целей.' },
  { id: 'fan', number: '04', title: 'Футбольный гений', art: 'v692/fan', brief: 'Пять игроков по подсказкам. Четыре верных ответа хватит для победы.' },
  { id: 'passenger', number: '05', title: 'Санта устроился на Wildberries', art: 'v69/warehouse', brief: 'Двенадцать заказов за две минуты. Срочные позиции и брак проверяй отдельно.' },
  { id: 'manholeUltra', number: '08', title: 'Подземный ультрас', art: 'v69/ultra', brief: 'Угадай игроков, восстанови порядок клубов и собери пары.' },
] as const;
const alreadyLive = [
  ['grinch', 'Украденное Рождество'], ['snowman', 'Снежная перестрелка'],
  ['magic', 'Сердце города'], ['chimneySanta', 'Спасательная операция'],
] as const;
type TrialHost = { open(id: PracticeTrialId, config: { qa: boolean }): boolean; dispose(): void; current(): PracticeTrialId | null };
type Trace = (event: string, context: { id?: string; phase?: string }) => void;
type CreateMasterPlayer = (options: { service: ReturnType<typeof createVisualPractice>; returnKey: string; onExit: () => void; trace: Trace }) => TrialHost;
const returnKey = 'footballrace:visual-qa:trial-return';
const clearReturnKey = () => { try { sessionStorage.removeItem(returnKey); } catch { /* Optional browser marker, not progress. */ } };

function labelSurface(scenario: PracticeScenario, { id, phase }: Parameters<Trace>[1]) {
  const dialog = document.querySelector<HTMLDialogElement>('dialog.fr-trial-dialog[data-testid="trial-overlay"][open]');
  if (!dialog || dialog.dataset.trialId !== id) return;
  dialog.dataset.localTrialPresentation = scenario;
  const header = dialog.querySelector('.ft2-eyebrow, .fr69-kicker');
  if (header && !header.querySelector('[data-visible-qa-callout]')) {
    const tag = document.createElement('span');
    tag.dataset.visibleQaCallout = 'true';
    tag.style.color = '#f3d09a';
    tag.style.fontWeight = '850';
    tag.textContent = scenario === 'practice' ? 'Тренировка · ' : 'Макет перезарядки · ';
    header.prepend(tag);
  }
  if (phase === 'result') {
    const status = dialog.querySelector('.fr66-outcome');
    if (status) {
      const result = scenario === 'cooldown-fixture' ? 'Экран перезарядки · макет'
        : dialog.querySelector('[data-won="true"]') ? 'Учебная победа' : 'Учебная неудача';
      status.textContent = result;
      status.setAttribute('aria-label', result);
    }
    // Hide campaign progress even from the accessibility tree. Only QA results are present here.
    dialog.querySelectorAll<HTMLElement>('.ft2-win .ft2-goal').forEach(node => { node.hidden = true; node.style.display = 'none'; });
  }
  if (phase === 'countdown') {
    const description = dialog.querySelector('.ft2-playfoot > span:first-child');
    if (description) description.textContent = 'Выход завершит эту тренировку. Результат не сохраняется.';
    const exit = dialog.querySelector('.ft2-close');
    exit?.setAttribute('aria-label', 'Закончить тренировку и выйти');
    exit?.setAttribute('title', 'Закончить тренировку и выйти');
  }
}

export function WinterVisualQA({ initialTrial, rewardsEnabled = false }: { initialTrial?: DeferredWinterTrial; rewardsEnabled?: boolean }) {
  const player = useRef<TrialHost | null>(null);
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const opening = useRef(false);
  const dead = useRef(false);
  const origin = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    dead.current = false;
    setReady(true);
    return () => { dead.current = true; player.current?.dispose(); player.current = null; clearReturnKey(); };
  }, []);
  async function open(id: PracticeTrialId, scenario: PracticeScenario, trigger: HTMLButtonElement) {
    if (opening.current || player.current?.current()) return;
    opening.current = true;
    origin.current = trigger;
    setLoading(true);
    setMessage('');
    const release = () => {
      const old = player.current;
      player.current = null;
      old?.dispose();
      clearReturnKey();
      if (!dead.current) origin.current?.focus({ preventScroll: true });
    };
    try {
      const trialPlayer = '/trials/player.js';
      const trialService = '/trials/service.js';
      const [{ createTrialPlayer }, { createDemoService }] = await Promise.all([
        import(/* webpackIgnore: true */ trialPlayer) as Promise<{ createTrialPlayer: CreateMasterPlayer }>,
        import(/* webpackIgnore: true */ trialService) as Promise<{ createDemoService: CreateMasterService }>,
      ]);
      if (dead.current) return;
      const service = createVisualPractice(createDemoService, id, scenario);
      player.current = createTrialPlayer({
        service, returnKey, onExit: release,
        trace: (event, context) => { if (event === 'phase' || event === 'playing') labelSurface(scenario, context); },
      });
      if (!player.current.open(id, { qa: false })) {
        release();
        setMessage('Сцена не открылась. Попробуй ещё раз.');
      }
    } catch { if (!dead.current) { release(); setMessage('Не удалось загрузить площадку. Попробуй ещё раз.'); } }
    finally { opening.current = false; if (!dead.current) setLoading(false); }
  }
  return <main className={styles.main} aria-label="Локальная визуальная проверка FootballRace">
    <header className={styles.station}>
      <div>
        <a className={styles.back} href="/">← На карту</a>
        <p className={styles.kicker}>Зимняя столица · локальный QA</p>
        <h1>Проверка испытаний</h1>
        <div className={styles.actions}>
          <a className="btn btn--ghost" href="/winter-master-qa/tactics">Проверить применение тактики</a>
          {rewardsEnabled && <a className="btn btn--ghost" href="/winter-master-qa/mechanics">Зимние механики</a>}
          <a className="btn btn--ghost" href="/winter-master-qa/equipment">Коллекция и экипировка</a>
          {rewardsEnabled && <><a className="btn btn--ghost" href="/winter-master-qa/rewards">Проверить сцены наград</a><a className="btn btn--ghost" href="/winter-master-qa/cinematics">Новые постановки</a></>}
        </div>
        <p>Оригинальные сцены и правила Master. Тренировка запускается заново после выхода; прогресс, награды и перезарядка аккаунта не меняются.</p>
      </div>
      <span className={styles.local}>ИЗОЛИРОВАНО · БЕЗ НАГРАД</span>
    </header>
    <section aria-label="Оригинальные испытания">
      <div className={styles.grid}>
      {priority.map(({ id, number, title, art, brief }) => (
        <article className={styles.tile} key={id} data-selected={initialTrial === id} data-presentation-trial={id}>
          <div className={styles.picture} style={{ backgroundImage: `linear-gradient(180deg,#121a2b11,#111825d6 100%),url("/trials/assets/art/${art}-sm.webp")` }}>
            <span>{number} / 08</span>
          </div>
          <div className={styles.deck}>
            <h2>{title}</h2><p>{brief}</p>
            <div className={styles.actions}>
              <button type="button" className="btn btn--primary" aria-label={title} disabled={!ready || loading} onClick={(event) => void open(id, 'practice', event.currentTarget)}>Тренировка</button>
              <button type="button" className="btn btn--ghost" disabled={!ready || loading} onClick={(event) => void open(id, 'cooldown-fixture', event.currentTarget)}>Макет перезарядки</button>
            </div>
          </div>
        </article>
      ))}
      </div>
      <p className={styles.status} role="status">{loading ? 'Загружаем площадку…' : message}</p>
      <aside className={styles.connected}>
      <h2>Тренировки для уже подключённых испытаний</h2>
      <div className={styles.actions}>
        {alreadyLive.map(([id, title]) => <button key={id} type="button" className="btn btn--ghost" disabled={!ready || loading} onClick={(event) => void open(id, 'practice', event.currentTarget)}>{title}</button>)}
      </div>
      </aside>
    </section>
    <WinterCosmeticGallery />
  </main>;
}
