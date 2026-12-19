'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isWinterEquipmentId, projectWinterEquipment, readWinterEquipment,
  WINTER_EQUIPMENT_SLOTS, winterEquipmentIntent, winterEquipmentSlot, type WinterEquipmentId,
  type WinterEquipmentSnapshot, type WinterEquipmentSource, type WinterEquipmentTransport } from '@/lib/game/winter-equipment-contract';
import { ClubFittingRoom } from './ClubFittingRoom';
import { DressingNiche } from './DressingNiche';
import type { LockerFamily } from './catalog';
import { COLLECTION_FAMILIES } from './collection-categories';
import { asOwnedEquipmentId, COLLECTION_TOTAL, ownedCollectionItems, type CollectionItem } from './owned-collection-view';
import styles from './winter-equipment-collection.module.css';

type Props = {
  snapshot?: WinterEquipmentSnapshot;
  catalog: readonly CollectionItem[];
  showQaCatalog?: boolean;
  source?: WinterEquipmentSource;
  submit?: WinterEquipmentTransport;
  read?: () => Promise<WinterEquipmentSnapshot | undefined>;
  muted?: boolean;
};
type Filter = 'all' | 'owned' | 'missing';
const names = { token: 'Фишка', dice: 'Кубик', trail: 'Трейл', aura: 'Аура' } as const;

export function WinterEquipmentCollection({ snapshot, catalog, showQaCatalog = false,
  source = 'server', submit, read, muted = false }: Props) {
  const router = useRouter();
  const local = source === 'local-preview';
  const allQa = local && showQaCatalog;
  const base = readWinterEquipment(snapshot);
  // A grant can change ownership without changing the loadout revision. Do not retain
  // a receipt over a newer server-owned collection that happens to share a revision.
  const baseKey = base ? JSON.stringify([base.revision, [...base.ownedIds].sort()]) : undefined;
  const [accepted, setAccepted] = useState<{ atBase: string; value: WinterEquipmentSnapshot }>();
  const view = accepted?.atBase === baseKey ? accepted?.value ?? base : base;
  const slots = view?.active ?? {};
  const [family, setFamily] = useState<LockerFamily>('tokens');
  const [filter, setFilter] = useState<Filter>('all');
  const [picked, setPicked] = useState<WinterEquipmentId>();
  const [presented, setPresented] = useState<string>();
  const desired = useRef<string | undefined>(undefined);
  const recent = useRef<Partial<Record<LockerFamily, WinterEquipmentId>>>({});
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const request = useRef(0);
  const inFlight = useRef(false);
  useEffect(() => {
    request.current++;
    inFlight.current = false;
    setPending(false);
    return () => { request.current++; inFlight.current = false; };
  }, [source, baseKey]);

  const owned = ownedCollectionItems(catalog, view);
  const fittingChoices = allQa ? catalog : owned;
  const owns = (id: WinterEquipmentId) => view?.ownedIds.includes(id) === true;
  const inFamily = (nextFamily: LockerFamily, nextFilter: Filter) =>
    fittingChoices.filter(({family, id}) => family === nextFamily && isWinterEquipmentId(id)
      && (!allQa || nextFilter === 'all' || owns(id) === (nextFilter === 'owned')));
  const entries = inFamily(family, filter);
  const target = entries.find(entry => entry.id === picked) ?? entries[0];
  const targetId = asOwnedEquipmentId(target?.id, fittingChoices);
  desired.current = target?.id;
  const settlePreview = useCallback((id:string) => {
    if (desired.current === id) setPresented(id);
  }, []);
  const previous = target && fittingChoices.find(entry => entry.id === presented);
  const display = previous ?? target;
  const displayedId = asOwnedEquipmentId(display?.id, fittingChoices);
  const previewBusy = !!target && target.id !== presented;
  const previewLayers = display && target && display.id !== target.id ? [display,target] : display ? [display] : [];
  const active = displayedId ? slots[winterEquipmentSlot(displayedId)] === displayedId : false;
  const ownState = displayedId ? owns(displayedId) : false;
  const projected = local ? projectWinterEquipment(slots) : undefined;

  function select(id: WinterEquipmentId) {
    const item = fittingChoices.find(entry => entry.id === id);
    if (!item) return;
    if (family !== item.family) setFamily(item.family);
    if (allQa && filter !== 'all' && owns(id) !== (filter === 'owned')) setFilter('all');
    desired.current = id;
    setPicked(id);
    recent.current[item.family] = id;
    setFeedback('');
  }

  function browse(nextFamily: LockerFamily, nextFilter: Filter) {
    setFamily(nextFamily);
    if (allQa) setFilter(nextFilter);
    const eligible = inFamily(nextFamily, nextFilter);
    const next = eligible.find(entry => entry.id === recent.current[nextFamily]) ?? eligible[0];
    const id = asOwnedEquipmentId(next?.id, eligible);
    if (id) recent.current[nextFamily] = id;
    desired.current = id;
    setPicked(id);
    setFeedback('');
  }

  async function change() {
    if (!submit || !view || !baseKey || !displayedId || previewBusy || desired.current !== displayedId || inFlight.current) return;
    const intent = winterEquipmentIntent(view, displayedId, active ? 'unequip' : 'equip');
    if (!intent) return;
    inFlight.current = true;
    const index = ++request.current;
    setPending(true);
    setFeedback('');
    try {
      const result = await submit(intent);
      if (request.current !== index) return;
      if (result.source !== source) {
        setFeedback('Источник ответа не совпал. Слот не изменён.');
        return;
      }
      if (result.kind === 'rejected') {
        const next = readWinterEquipment(result.snapshot);
        if (next) setAccepted({ atBase: baseKey, value: next });
        setFeedback(result.message || 'Не удалось изменить слот.');
        if (next && !local) router.refresh();
        return;
      }
      const next = readWinterEquipment(result.snapshot);
      const slotOk = intent.op === 'equip' ? next?.active[intent.slot] === intent.itemId : !next?.active[intent.slot];
      if (!next || next.revision === view.revision || !slotOk) {
        setFeedback('Подтверждённое состояние слота не получено.');
        return;
      }
      setAccepted({ atBase: baseKey, value: next });
      setFeedback(local ? 'Изменён только демонстрационный слот.' : 'Слот обновлён.');
      if (!local) router.refresh();
    } catch {
      if (request.current !== index) return;
      // A transport failure can follow a committed server write. Reconcile once,
      // without replaying the mutation or guessing the outcome from the network.
      const fresh = !local && read
        ? readWinterEquipment(await Promise.resolve().then(read).catch(() => undefined))
        : undefined;
      if (request.current !== index) return;
      if (fresh) {
        const activeNow = fresh.active[intent.slot];
        const matches = intent.op === 'equip' ? activeNow === intent.itemId : !activeNow;
        setAccepted({ atBase: baseKey, value: fresh });
        setFeedback(matches && fresh.revision !== view.revision ? 'Слот обновлён.' : 'Сверили экипировку. Проверь активный слот.');
        router.refresh();
      } else {
        setFeedback('Статус слота пока неизвестен. Не удалось сверить экипировку.');
      }
    } finally {
      if (request.current === index) {
        inFlight.current = false;
        setPending(false);
      }
    }
  }

  const category = COLLECTION_FAMILIES.find(row=>row.id===family)!;
  const displayCategory = COLLECTION_FAMILIES.find(row=>row.id === display?.family) ?? category;
  const displayedIndex = entries.findIndex(item => item.id === targetId);
  const step = (direction: 1 | -1) => {
    const next = entries[(displayedIndex + direction + entries.length) % entries.length];
    if (next && isWinterEquipmentId(next.id)) select(next.id);
  };
  return <section className={styles.collection} aria-label="Коллекция индивидуальности"
    data-equipment-mode={local ? 'local-preview' : view ? 'server' : 'unavailable'}
    data-preview-token={projected?.ordinary.token} data-preview-dice={projected?.ordinary.dice}
    data-preview-trail={projected?.ordinary.trail} data-preview-aura={projected?.exclusiveAura ? 'christmas-thief' : projected?.ordinary.aura}>
    <header className={styles.head}>
      <div className={styles.wordmark}><span aria-hidden="true">FR</span><p>ФУТБОЛЬНЫЙ КЛУБ<br/>ЗИМНЯЯ СТОЛИЦА</p></div>
      <Link href="/" prefetch={false} className={styles.exit}>← На карту</Link>
    </header>
    <div className={styles.title}>
      <div><p>ЛИЧНАЯ ЭКИПИРОВКА</p><h1>Персонализация</h1></div>
      <strong data-equipment-count>{view ? `${view.ownedIds.length} из ${COLLECTION_TOTAL} получено` : 'Коллекция недоступна'}
        {view && <progress max={COLLECTION_TOTAL} value={view.ownedIds.length} aria-label="Прогресс коллекции" />}
      </strong>
    </div>
    {local ? <p className={styles.note} role="note">Демонстрационные предметы и слоты. Примерка ничего не выдаёт и не меняет игру.</p>
      : !view && <p className={styles.note}>Не удалось загрузить коллекцию. Попробуй вернуться сюда чуть позже.</p>}
    <div className={styles.families} role="group" aria-label="Категории">
      {COLLECTION_FAMILIES.map((entry,i) => <button key={entry.id} type="button" disabled={pending} aria-pressed={entry.id===family}
        onClick={()=>browse(entry.id,filter)}><span>0{i+1}</span><b>{entry.title}</b><small>{entry.line}</small></button>)}
    </div>
    <div className={styles.bay} data-collection-family={display?.family ?? family} style={{'--gear':display?.ink??'#b3d4ef'} as CSSProperties}>
      <section className={styles.stage} aria-label="Предпросмотр предмета" aria-busy={pending || previewBusy} data-preview-presented={display?.id} data-preview-target={target?.id}>
        {target && entries.length > 1 && <div className={styles.stepper} role="group" aria-label="Листать предметы">
          <button type="button" aria-label="Предыдущий предмет" onClick={()=>step(-1)} disabled={pending}>‹</button>
          <span>{displayedIndex + 1} / {entries.length}</span>
          <button type="button" aria-label="Следующий предмет" onClick={()=>step(1)} disabled={pending}>›</button>
        </div>}
        {previewLayers.length ? previewLayers.map(layer => {
          const hidden = display?.id !== layer.id;
          return <div key={layer.id} className={styles.previewLayer} data-prepare-layer={hidden}
            aria-hidden={hidden || undefined} inert={hidden}>
            <ClubFittingRoom item={layer} choices={fittingChoices} token={slots.token} aura={slots.aura}
              trail={slots.trail} muted={muted} onSettled={settlePreview} />
          </div>;
        }) : <div className={styles.emptyStage}>
          <DressingNiche label="Свободная ниша" phase="ready"/>
          <div className={styles.emptyMessage}><b>Свободное место в экипировочной</b>{category.empty}</div>
        </div>}
      </section>
      <aside className={styles.pass} aria-label="Сведения о предмете">
        <p className={styles.kicker}>{displayCategory.title} / {displayCategory.line}</p>
        <h2>{display?.label ?? 'Пока без экипировки'}</h2>
        {display && <>
          <span className={styles.flag} data-active={active}>{active ? 'ЭКИПИРОВАНО' : ownState === true ? 'В КОЛЛЕКЦИИ' : ownState === false ? 'НЕ ПОЛУЧЕНО' : 'ТОЛЬКО ПРОСМОТР'}</span>
          <p className={styles.itemNote}>{displayedId === 'christmas-thief' ? 'Эксклюзивная награда «Охотника за секретами» за восемь побед.' :
            ownState===false ? 'Предмет можно примерить. Экипировка станет доступна после получения.' :
            display.family==='dice' ? 'Скин меняет вид и звук броска, но не его результат.' :
            display.family==='tokens' ? 'Твоя фишка видна на карте и другим участникам.' :
            display.family==='trails' ? 'Трейл виден во время движения и затухает после остановки.' :
            'Аура окружает фишку на карте, в движении и на месте.'}</p>
          {submit && view && displayedId && ownState && <button className={styles.equip} type="button" disabled={pending || previewBusy}
            onClick={()=>void change()}>{pending ? 'Подтверждаем…' : active ? 'Снять' : slots[winterEquipmentSlot(displayedId)] ? 'Заменить' : 'Экипировать'}</button>}
        </>}
        {previewBusy && <p className={styles.feedback} role="status">Готовим «{target?.label}»…</p>}
        {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
        <div className={styles.slotArea}>
          <div className={styles.kicker}>НА КАРТЕ СЕЙЧАС</div>
          <div className={styles.slots} role="group" aria-label="Активные слоты">
            {WINTER_EQUIPMENT_SLOTS.map((slot,i) => {
              const id=asOwnedEquipmentId(slots[slot], owned), entry=owned.find(row=>row.id===id);
              return <button type="button" key={slot} data-equipment-slot={slot} disabled={!entry||pending} onClick={()=>id&&select(id)}>
                <span aria-hidden="true">0{i+1}</span><small>{names[slot]}</small><b>{entry?.label??(view?'Пусто':'Нет данных')}</b></button>;
            })}
          </div>
        </div>
      </aside>
    </div>
    {(entries.length > 0 || allQa) && <section className={styles.inventory} aria-label="Список предметов">
      <div className={styles.inventoryHead}>
        <h2>Коллекция <span>/ {category.title}</span></h2>
        {allQa && view && <div className={styles.filters} role="group" aria-label="Фильтр владения">
          {([['all','Все'],['owned','Получены'],['missing','Не получены']] as const).map(([id,label])=><button
            key={id} type="button" disabled={pending} aria-pressed={id===filter} onClick={()=>browse(family,id)}>{label}</button>)}
        </div>}
      </div>
      <ul className={styles.items}>
        {!entries.length && <li className={styles.note}>Полученные предметы этого раздела появятся на полке.</li>}
        {entries.map((item, index)=>{
          const id=item.id;
          if (!isWinterEquipmentId(id)) return null;
          const held=owns(id);
          return <li key={id}><button type="button" data-equipment-item={id} data-owned={String(held)}
            aria-pressed={targetId===id} disabled={pending} onClick={()=>select(id)} style={{'--item-ink':item.ink} as CSSProperties}>
            <span className={styles.shelfIndex} aria-hidden="true">0{index+1}</span>
            {item.poster && <img alt="" src={item.poster} loading="lazy" />}
            <b>{item.label}</b><small>{slots[winterEquipmentSlot(id)]===id ? 'Экипировано' :
              held===true ? 'Получен' : held===false ? 'Не получен' : 'Статус неизвестен'}</small>
          </button></li>;
        })}
      </ul>
    </section>}
  </section>;
}
