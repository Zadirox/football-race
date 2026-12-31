'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent, type ReactNode } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { openPackAction } from '@/lib/actions/cards';
import { preloadRevealSfx, playRevealStart } from '@/lib/game/reveal-sfx';
import { acquirePackAudio } from '@/lib/ui/pack-audio-ownership';
import { CardTile } from '@/components/cards/CardTile';
import type { FutCardPalette, FutCardVariant } from '@/components/cards/FutCard';
import { PackOpenReveal } from '@/components/cards/walkout/PackOpenRevealEntry';
import { Notice } from '@/components/ui/Panel';
import { RARITY_LABEL_RU, ROLE_TITLE_RU } from '@/lib/game/cards-ui';
import type { CollectionProgressView } from '@/lib/repo/cards';
import type { CardSetKind, OwnedCardView, PackGrantView, PackOpenResultView } from '@/lib/types';
import { RewardGalleryNavigation } from '@/components/winter-chests/RewardGalleryNavigation';
import { asCollectionShelf, collectionShelves, collectionShelfFromHash, readShelfScroll, type CollectionShelf } from '@/lib/game/collection-shelves';
import styles from './collection-desk.module.css';
import '../art75-compact.css';

const NATIONAL_SET_ID = '00000000-0000-0000-0000-00000000c001';
const CLUB_SET_ID = '00000000-0000-0000-0000-00000000c002';

type SetTab = {
  id: string;
  kind: CardSetKind;
  title: string;
  packSubtitle: string;
  preopenKicker: string;
  preopenTitle: string;
  teamFilterLabel: string;
  teamFilterAll: string;
  searchPlaceholder: string;
};

const SET_TABS: SetTab[] = [
  {
    id: NATIONAL_SET_ID,
    kind: 'national',
    title: 'Сборные',
    packSubtitle: '1 карточка без дублей.',
    preopenKicker: 'NATIONAL PACK',
    preopenTitle: 'Сборные',
    teamFilterLabel: 'Сборная',
    teamFilterAll: 'Все сборные',
    searchPlaceholder: 'Поиск: игрок или сборная',
  },
  {
    id: CLUB_SET_ID,
    kind: 'club',
    title: 'Клубы',
    packSubtitle: '1 карточка + шанс 10% на вторую, без дублей.',
    preopenKicker: 'CLUB PACK',
    preopenTitle: 'Клубы',
    teamFilterLabel: 'Клуб',
    teamFilterAll: 'Все клубы',
    searchPlaceholder: 'Поиск: игрок или клуб',
  },
];

type Props = {
  packs: PackGrantView[];
  cards: OwnedCardView[];
  progresses: CollectionProgressView[];
  rewardGallery?: ReactNode;
  initialShelf?: CollectionShelf;
  initialReadyCount?: number;
  sessionKey?: string;
};

const RARITY_ORDER: Record<OwnedCardView['rarity'], number> = {
  legend: 0,
  epic: 1,
  rare: 2,
  common: 3,
};

const RARITIES: OwnedCardView['rarity'][] = ['common', 'rare', 'epic', 'legend'];
const ROLES: OwnedCardView['roleGroup'][] = ['GK', 'DEF', 'MID', 'FWD'];
const PAGE_SIZE = 25;
const PACK_SOURCE: Record<PackGrantView['source'], string> = {
  admin: 'От админа',
  matchday: 'За игровой день',
  cell: 'За клетку карты',
  triumph_chest: 'Из сундука триумфа',
  secret_wish: 'Тайное желание',
};

function DeskMark({ kind }: { kind: CardSetKind }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    {kind === 'club'
      ? <path d="M12 2.5 20 6v5.5c0 4.7-3.1 7.7-8 10-4.9-2.3-8-5.3-8-10V6l8-3.5Zm0 4v7.5m-3.5-4 3.5 4 3.5-4" />
      : <><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18M5.2 7.5h13.6m-13.6 9h13.6" /></>}
  </svg>;
}

function pct(owned: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((owned / total) * 100);
}

function emptyProgress(setId: string): CollectionProgressView {
  return {
    setId,
    owned: 0,
    total: 0,
    byRarity: {
      common: { owned: 0, total: 0 },
      rare: { owned: 0, total: 0 },
      epic: { owned: 0, total: 0 },
      legend: { owned: 0, total: 0 },
    },
  };
}

export function CollectionClient({ packs, cards, progresses, rewardGallery, initialShelf, initialReadyCount=0, sessionKey }: Props) {
  const desk=useRef<HTMLDivElement>(null);
  const sectionButtons=useRef<Partial<Record<CollectionShelf,HTMLButtonElement|null>>>({});
  const scrollByShelf=useRef<Partial<Record<CollectionShelf,number>>>({});
  const [shelf,setShelf]=useState<CollectionShelf>(rewardGallery?(initialShelf??'cards'):'cards');
  const [readyCount,setReadyCount]=useState(initialReadyCount);
  const [shelfRestored,setShelfRestored]=useState(false);
  const activeShelf=useRef(shelf);
  activeShelf.current=shelf;
  const rewardNavigation=useMemo(()=>({section:(shelf==='history'?'history':'ready') as 'history'|'ready',reportReady:setReadyCount}),[shelf]);
  const sectionLabels:Record<CollectionShelf,string>={cards:'Карточки',rewards:`Сундуки и подарки · ${readyCount}`,history:'История'};

  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [packList, setPackList] = useState(packs);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [preopen, setPreopen] = useState<SetTab | null>(null);
  const [preopenImgError, setPreopenImgError] = useState(false);
  const [revealQueue, setRevealQueue] = useState<OwnedCardView[]>([]);
  const [useLegacyReveal, setUseLegacyReveal] = useState(false);
  const [revealIndex, setRevealIndex] = useState(0);
  const [revealComplete, setRevealComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const packFlow = useRef<{ release: () => void; stopIntro?: () => void } | null>(null);
  useEffect(() => () => {
    const flow = packFlow.current;
    packFlow.current = null;
    flow?.stopIntro?.();
    flow?.release();
  }, []);

  const progressBySet = useMemo(() => {
    const map = new Map<string, CollectionProgressView>();
    for (const p of progresses) map.set(p.setId, p);
    return map;
  }, [progresses]);

  const availableTabs = useMemo(() => {
    return SET_TABS.filter((tab) => {
      const prog = progressBySet.get(tab.id);
      const hasCards = cards.some((c) => c.setId === tab.id);
      const hasPacks = packs.some((p) => p.setId === tab.id);
      return (prog?.total ?? 0) > 0 || hasCards || hasPacks;
    });
  }, [cards, packs, progressBySet]);

  const [activeSetId, setActiveSetId] = useState<string>(() => {
    if (packs.length > 0) return packs[0]!.setId;
    return availableTabs[0]?.id ?? NATIONAL_SET_ID;
  });

  useEffect(() => {
    setPackList(packs);
  }, [packs]);

  useEffect(() => {
    if (availableTabs.length === 0) return;
    if (!availableTabs.some((t) => t.id === activeSetId)) {
      setActiveSetId(availableTabs[0]!.id);
    }
  }, [availableTabs, activeSetId]);

  const activeTab = useMemo(
    () => availableTabs.find((t) => t.id === activeSetId) ?? availableTabs[0] ?? SET_TABS[0]!,
    [availableTabs, activeSetId],
  );

  const activeProgress = progressBySet.get(activeTab.id) ?? emptyProgress(activeTab.id);
  const activePacks = useMemo(() => packList.filter((p) => p.setId === activeTab.id), [packList, activeTab.id]);
  const activeCardsAll = useMemo(() => cards.filter((c) => c.setId === activeTab.id), [cards, activeTab.id]);

  const revealActive = preopen !== null || revealQueue.length > 0 || revealComplete;
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (revealActive) document.documentElement.dataset.packOpening = 'true';
    else delete document.documentElement.dataset.packOpening;
    return () => {
      delete document.documentElement.dataset.packOpening;
    };
  }, [revealActive]);

  const [variant, setVariant] = useState<FutCardVariant>('fut');
  const [palette, setPalette] = useState<FutCardPalette>('fut');
  const [query, setQuery] = useState('');
  const [rarity, setRarity] = useState<'all' | OwnedCardView['rarity']>('all');
  const [role, setRole] = useState<'all' | OwnedCardView['roleGroup']>('all');
  const [team, setTeam] = useState<'all' | string>('all');
  const [sort, setSort] = useState<'rarity' | 'rating' | 'name'>('rarity');
  const [expansion, setExpansion] = useState<{ key: string; count: number } | null>(null);
  const filterKey = JSON.stringify([activeTab.id, query, rarity, role, team, sort]);
  const shownCount = expansion?.key === filterKey ? expansion.count : PAGE_SIZE;

  const currentShelfSettings=useRef<Record<string,unknown>>({});
  currentShelfSettings.current={shelf,activeSetId,query,rarity,role,team,sort,variant,palette,expansion};
  const shelfStorageKey=sessionKey?`fr.collection.shelves.3:${sessionKey}`:null;
  useEffect(()=>{
    try {
      const row=shelfStorageKey?JSON.parse(sessionStorage.getItem(shelfStorageKey)??'null'):null;
      const requested=initialShelf??collectionShelfFromHash(location.hash)??asCollectionShelf(row?.shelf);
      if(rewardGallery&&requested)setShelf(requested);
      if(row&&typeof row==='object'){
       scrollByShelf.current=readShelfScroll(row.scrolls);
       if(SET_TABS.some(x=>x.id===row.activeSetId))setActiveSetId(row.activeSetId);
       if(typeof row.query==='string')setQuery(row.query.slice(0,120));
       if(row.rarity==='all'||RARITIES.includes(row.rarity))setRarity(row.rarity);
       if(row.role==='all'||ROLES.includes(row.role))setRole(row.role);
       if(typeof row.team==='string')setTeam(row.team.slice(0,120));
       if(['rarity','rating','name'].includes(row.sort))setSort(row.sort);
       if(row.variant==='fut'||row.variant==='premium')setVariant(row.variant);
       if(row.palette==='fut'||row.palette==='lux')setPalette(row.palette);
       const e=row.expansion;
       if(e&&typeof e.key==='string'&&e.key.length<=500&&Number.isInteger(e.count)&&e.count>=PAGE_SIZE&&e.count<=5000)setExpansion(e);
      }
    } catch { /* A blocked browser storage permission must not affect Collection. */ }
    setShelfRestored(true);
    function followAnchor(){
      const requested=collectionShelfFromHash(location.hash)??asCollectionShelf(new URL(location.href).searchParams.get('shelf'));
      if(rewardGallery&&requested)setShelf(requested);
    }
    window.addEventListener('hashchange',followAnchor);window.addEventListener('popstate',followAnchor);
    return()=>{window.removeEventListener('hashchange',followAnchor);window.removeEventListener('popstate',followAnchor);};
    // Initial restore only: new RSC data should not overwrite local edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[shelfStorageKey]);
  useLayoutEffect(()=>{
    if(!shelfRestored)return;
    const scroller=desk.current?.closest<HTMLElement>('.panel__body');
    if(!scroller)return;
    scroller.scrollTop=scrollByShelf.current[shelf]??0;
  },[shelf,shelfRestored]);
  useEffect(()=>{
    if(!shelfRestored||!shelfStorageKey)return;
    const scroller=desk.current?.closest<HTMLElement>('.panel__body');
    let t:number|undefined;
    const flush=()=>{try{sessionStorage.setItem(shelfStorageKey,JSON.stringify({...currentShelfSettings.current,scrolls:scrollByShelf.current}));}catch{/* optional */}};
    const onScroll=()=>{
      if(scroller)scrollByShelf.current[activeShelf.current]=scroller.scrollTop;
      window.clearTimeout(t);t=window.setTimeout(flush,150);
    };
    scroller?.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('pagehide',flush);
    return()=>{window.clearTimeout(t);scroller?.removeEventListener('scroll',onScroll);window.removeEventListener('pagehide',flush);flush();};
  },[shelfRestored,shelfStorageKey]);
  function selectShelf(next:CollectionShelf,focus=false){
    if(!rewardGallery||revealActive)return;
    const scroller=desk.current?.closest<HTMLElement>('.panel__body');
    if(scroller)scrollByShelf.current[shelf]=scroller.scrollTop;
    setShelf(next);
    if(focus)sectionButtons.current[next]?.focus({preventScroll:true});
    const url=new URL(location.href);
    url.searchParams.set('shelf',next);
    if(collectionShelfFromHash(url.hash))url.hash='';
    window.history.replaceState(null,'',url);
  }
  function shelfKey(event:KeyboardEvent<HTMLButtonElement>,current:CollectionShelf){
    const i=collectionShelves.indexOf(current);
    const next=event.key==='Home'?0:event.key==='End'?2:
      event.key==='ArrowRight'?(i+1)%3:event.key==='ArrowLeft'?(i+2)%3:-1;
    if(next<0)return;
    event.preventDefault();selectShelf(collectionShelves[next]!,true);
  }


  const poolComplete = activeProgress.total > 0 && activeProgress.owned >= activeProgress.total;
  const percent = pct(activeProgress.owned, activeProgress.total);

  const teams = useMemo(() => {
    const set = new Set<string>();
    for (const c of activeCardsAll) {
      const label = c.clubName || c.nationalTeam;
      if (label) set.add(label);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'ru'));
  }, [activeCardsAll]);

  const visibleCards = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ru');
    let list = activeCardsAll.filter((c) => {
      const teamLabel = c.clubName || c.nationalTeam;
      if (rarity !== 'all' && c.rarity !== rarity) return false;
      if (role !== 'all' && c.roleGroup !== role) return false;
      if (team !== 'all' && teamLabel !== team) return false;
      if (q) {
        const hay = `${c.playerName} ${teamLabel}`.toLocaleLowerCase('ru');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sort === 'rating') {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return a.playerName.localeCompare(b.playerName, 'ru');
      }
      if (sort === 'name') return a.playerName.localeCompare(b.playerName, 'ru');
      const r = RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
      if (r !== 0) return r;
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.playerName.localeCompare(b.playerName, 'ru');
    });
    return list;
  }, [activeCardsAll, query, rarity, role, team, sort]);

  const hasActiveFilters = query.trim() !== '' || rarity !== 'all' || role !== 'all' || team !== 'all';

  const open = (grant: PackGrantView) => {
    if (packFlow.current || pending || preopen || revealQueue.length > 0 || revealComplete) return;
    // Owner starts inside the genuine gesture, before the existing intro cue.
    // The same lease survives every card and only releases at the last exit.
    const flow: { release: () => void; stopIntro?: () => void } = { release: acquirePackAudio() };
    packFlow.current = flow;
    const abort = () => {
      if (packFlow.current !== flow) return;
      packFlow.current = null;
      flow.stopIntro?.();
      flow.release();
    };
    const tab = SET_TABS.find((t) => t.id === grant.setId) ?? activeTab;
    setError(null);
    setOpeningId(grant.id);
    setPreopenImgError(false);
    setPreopen(tab);
    try { preloadRevealSfx(); flow.stopIntro = playRevealStart(); }
    catch { /* Audio availability never blocks the authorized pack action. */ }
    const started = Date.now();
    startTransition(async () => {
      try {
        const res = await openPackAction(grant.id);
        const wait = Math.max(0, 1800 - (Date.now() - started));
        if (wait) await new Promise((r) => setTimeout(r, wait));
        if (packFlow.current !== flow) return; // Left the route; do not resurrect a detached scene.
        setOpeningId(null);
        if (!res.ok) {
          abort();
          setPreopen(null);
          setError(res.message);
          return;
        }
        setPackList((prev) => prev.filter((p) => p.id !== grant.id));
        const result: PackOpenResultView = res.result;
        // Club promotion and nested packs use the same entry as other club packs.
        setUseLegacyReveal(grant.source === 'secret_wish');
        if (result.cards && result.cards.length > 0) {
          setRevealQueue(result.cards);
          setRevealIndex(0);
          setRevealComplete(false);
        } else {
          setRevealQueue([]);
          setRevealIndex(0);
          setRevealComplete(true);
        }
        setPreopen(null);
      } catch {
        if (packFlow.current !== flow) return;
        abort();
        setOpeningId(null);
        setPreopen(null);
        setError('Не удалось открыть пак. Попробуйте ещё раз.');
      }
    });
  };

  const resetFilters = () => {
    setQuery('');
    setRarity('all');
    setRole('all');
    setTeam('all');
  };

  const closeReveal = () => {
    if (revealQueue.length > 0 && revealIndex < revealQueue.length - 1) {
      setRevealIndex((i) => i + 1);
      return;
    }
    setRevealQueue([]);
    setRevealIndex(0);
    setRevealComplete(false);
    const flow = packFlow.current;
    packFlow.current = null;
    flow?.stopIntro?.();
    flow?.release();
    window.dispatchEvent(new Event('cards:packs-changed'));
    router.refresh();
  };

  const currentRevealCard = revealQueue[revealIndex] ?? null;
  const [featuredPack, ...storedPacks] = activePacks;

  return (
    <div ref={desk} className={styles.desk} data-collection-desk>
      {rewardGallery&&<nav role="tablist" aria-label="Разделы Коллекции" className={styles.shelves}>
        {collectionShelves.map((section,index)=><button type="button" role="tab" id={`collection-tab-${section}`} key={section}
         aria-selected={section===shelf} aria-controls={section==='cards'?'collection-cards':'collection-rewards'}
         tabIndex={section===shelf?0:-1} ref={node=>{sectionButtons.current[section]=node;}}
         onClick={()=>selectShelf(section)} onKeyDown={event=>shelfKey(event,section)}>
          <span aria-hidden="true" className={styles.shelfIndex}>0{index+1}</span> <span>{sectionLabels[section]}</span>
        </button>)}
      </nav>}
      {preopen && (
        <div className="pack-preopen" aria-live="polite" aria-label="Подготовка к открытию пака">
          <div className="pack-preopen__bg" />
          <div className="pack-preopen__stage">
            <div className="pack-preopen__halo" />
            <div className="pack-preopen__ring pack-preopen__ring--a" />
            <div className="pack-preopen__ring pack-preopen__ring--b" />
            {!preopenImgError ? (
              <div className="pack-preopen__art">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/packs/${preopen.kind}-pack.png`}
                  alt=""
                  className="pack-preopen__art-img"
                  onError={() => setPreopenImgError(true)}
                />
                <div className="pack-preopen__sheen" />
              </div>
            ) : (
              <div className="pack-preopen__pack">
                <div className="pack-preopen__pack-face">
                  <span className="pack-preopen__kicker">{preopen.preopenKicker}</span>
                  <span className="pack-preopen__title">{preopen.preopenTitle}</span>
                  <span className="pack-preopen__sub">{preopen.kind === 'club' ? '1–2 карточки' : '1 карточка'}</span>
                </div>
                <div className="pack-preopen__sheen" />
              </div>
            )}
            <div className="pack-preopen__sparks" aria-hidden="true">
              <span /><span /><span /><span /><span /><span /><span /><span />
            </div>
            <div className="pack-preopen__caption">Подготовка к открытию…</div>
          </div>
        </div>
      )}

      {error && (
        <div style={{ marginBottom: 12 }}>
          <Notice tone="danger">{error}</Notice>
        </div>
      )}

      <div className={styles.cardsPane} role="tabpanel" id="collection-cards" aria-labelledby={rewardGallery?'collection-tab-cards':undefined} hidden={shelf!=='cards'}>
      <div className={styles.showcase}>
      <section className={styles.hero} aria-label="Обычные паки" data-has-pack={!!featuredPack}>
        {featuredPack && <div className={styles.heroArt} aria-hidden="true">
          <Image
            src={`/packs/${activeTab.kind}-pack.png`}
            alt="" width={300} height={390} sizes="(max-width: 620px) 140px, 250px"
          />
        </div>}
        <div className={styles.heroContent}>
          <div className={styles.kicker}>{featuredPack ? `Невскрытых паков · ${activePacks.length}` : 'Паки игрока'}</div>
          <h2>{featuredPack ? featuredPack.packTitle : 'Невскрытых паков нет'}</h2>
          <p>{poolComplete
            ? 'Набор собран. Пак не даст новую карточку: дубли не выдаются.'
            : featuredPack
              ? activeTab.packSubtitle
              : 'Пак можно получить за игровой день, на клетке «Пак на выбор» или от админа.'}</p>
          {featuredPack && <div className={styles.heroActions}>
            <button type="button" className={styles.primary} disabled={pending || revealActive} onClick={() => open(featuredPack)}>
              <DeskMark kind={activeTab.kind} />{pending && openingId === featuredPack.id ? 'Открываем…' : 'Открыть пак'}
            </button>
            <span className={styles.packSource}>{PACK_SOURCE[featuredPack.source]}</span>
          </div>}
        </div>
      </section>

      {storedPacks.length > 0 && <details className={styles.disclosure}>
        <summary>Остальные невскрытые паки <span>{storedPacks.length}</span></summary>
        <ul className={styles.packList}>
          {storedPacks.map(pack => <li key={pack.id}>
            <DeskMark kind={activeTab.kind} />
            <div><strong>{pack.packTitle}</strong><small>{PACK_SOURCE[pack.source]}</small></div>
            <button type="button" className={styles.subtle} disabled={pending || revealActive}
              aria-label={`Открыть пак: ${pack.packTitle}`} onClick={() => open(pack)}>
              {pending && openingId === pack.id ? 'Открываем…' : 'Открыть'}
            </button>
          </li>)}
        </ul>
      </details>}

      </div>

      <div className={styles.catalogHead}>
        <div className={styles.sets} role="group" aria-label="Наборы карточек">
          {(availableTabs.length > 0 ? availableTabs : [activeTab]).map(tab => {
            const prog = progressBySet.get(tab.id) ?? emptyProgress(tab.id);
            return <button key={tab.id} type="button" aria-pressed={tab.id === activeTab.id} onClick={() => {if(tab.id!==activeTab.id){setActiveSetId(tab.id);resetFilters();}}}>
              <DeskMark kind={tab.kind} /><strong>{tab.title}</strong><span>{prog.owned}/{prog.total}</span>
            </button>;
          })}
        </div>
        <div className={styles.progress}>
          <span>Прогресс <strong>{percent}%</strong></span>
          <div role="progressbar" aria-label="Прогресс коллекции" aria-valuenow={percent} aria-valuetext={`${activeProgress.owned} из ${activeProgress.total}`}>
            <div style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>

      <section className={styles.catalog} aria-label={`Карточки · ${activeTab.title}`}>
        <div className={styles.filters}>
          <label className={styles.search}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" />
            </svg>
            <input type="search" aria-label="Поиск по коллекции" value={query} onChange={event => setQuery(event.target.value)} placeholder={activeTab.searchPlaceholder} />
          </label>
          <label className={styles.field}>
            <span>Редкость</span>
            <select value={rarity} onChange={event => setRarity(event.target.value as typeof rarity)}>
              <option value="all">Все редкости</option>
              {RARITIES.map(r => <option key={r} value={r}>{RARITY_LABEL_RU[r]}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>Позиция</span>
            <select value={role} onChange={event => setRole(event.target.value as typeof role)}>
              <option value="all">Все позиции</option>
              {ROLES.map(r => <option key={r} value={r}>{ROLE_TITLE_RU[r]}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>{activeTab.teamFilterLabel}</span>
            <select value={team} onChange={event => setTeam(event.target.value)}>
              <option value="all">{activeTab.teamFilterAll}</option>
              {teams.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <div className={styles.catalogTools}>
          <label className={styles.sort}>
            <span>Сортировка</span>
            <select value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
              <option value="rarity">Редкость → рейтинг</option>
              <option value="rating">Рейтинг</option>
              <option value="name">Имя</option>
            </select>
          </label>
          <details className={styles.popover}>
            <summary>Вид карточек</summary>
            <div className={styles.settings}>
              <label className={styles.field}>
                <span>Стиль</span>
                <select value={variant} onChange={event => setVariant(event.target.value as FutCardVariant)}>
                  <option value="fut">Классический FUT</option>
                  <option value="premium">Премиум-тёмный</option>
                </select>
              </label>
              <label className={styles.field}>
                <span>Палитра</span>
                <select value={palette} onChange={event => setPalette(event.target.value as FutCardPalette)}>
                  <option value="fut">FUT-градиенты</option>
                  <option value="lux">Тёмный люкс</option>
                </select>
              </label>
            </div>
          </details>
          <details className={styles.popover}>
            <summary>Прогресс по редкостям</summary>
            <dl className={styles.rarityList}>
              {RARITIES.map(r => <div key={r} data-rarity={r}>
                <dt>{RARITY_LABEL_RU[r]}</dt><dd>{activeProgress.byRarity[r].owned}/{activeProgress.byRarity[r].total}</dd>
              </div>)}
            </dl>
          </details>
        </div>
        <div className={styles.collectionStatus}>
          <span aria-live="polite">Показано: <strong>{Math.min(visibleCards.length, shownCount)}</strong> из {visibleCards.length}{hasActiveFilters ? ` · всего в наборе ${activeCardsAll.length}` : ''}</span>
          {hasActiveFilters && <button type="button" className={styles.subtle} onClick={resetFilters}>Сбросить фильтры</button>}
          {poolComplete && <span className={styles.complete}>Набор собран</span>}
        </div>
        {activeCardsAll.length === 0 ? (
          <div className={styles.empty}>
            <DeskMark kind={activeTab.kind} /><h3>Первая карточка ещё впереди</h3>
            <p>Откройте пак, чтобы начать собирать этот набор.</p>
          </div>
        ) : visibleCards.length > 0 ? (
          <ul className={styles.gallery}>
            {visibleCards.slice(0, shownCount).map(card => <li key={card.instanceId} className={styles.shelf} data-card-rarity={card.rarity}>
              <CardTile card={card} variant={variant} palette={palette} />
            </li>)}
          </ul>
        ) : (
          <div className={styles.empty}><h3>Карточки не найдены</h3><p>Попробуйте изменить запрос или сбросить фильтры.</p>
            <button type="button" className={styles.subtle} onClick={resetFilters}>Сбросить фильтры</button>
          </div>
        )}
        {shownCount < visibleCards.length && <div className={styles.more}>
          <button type="button" className={styles.subtle} onClick={() => setExpansion({ key: filterKey, count: shownCount + PAGE_SIZE })}>
            Показать ещё {Math.min(PAGE_SIZE, visibleCards.length - shownCount)}
          </button>
        </div>}
      </section>

      </div>
      {rewardGallery && <section id="collection-rewards" role="tabpanel" className={styles.rewards} aria-labelledby={`collection-tab-${shelf==='history'?'history':'rewards'}`} hidden={shelf==='cards'} tabIndex={-1}>
        <RewardGalleryNavigation.Provider value={rewardNavigation}>{rewardGallery}</RewardGalleryNavigation.Provider>
      </section>}

      {(currentRevealCard || revealComplete) && (
        <PackOpenReveal
          card={revealComplete ? null : currentRevealCard}
          forceLegacy={useLegacyReveal}
          collectionComplete={revealComplete}
          variant={variant}
          palette={palette}
          poolCards={activeCardsAll}
          onClose={closeReveal}
        />
      )}

      {revealQueue.length > 1 && !revealComplete && (
        <div className="reveal-counter" aria-live="polite">Карта {revealIndex + 1} из {revealQueue.length}</div>
      )}

      <style jsx>{`
        .reveal-counter {
          position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 90;
          padding: 6px 12px; border-radius: 999px; background: rgba(10,14,18,0.85); color: #fff;
          border: 1px solid rgba(255,255,255,0.18); font-size: 12px; font-weight: 800; letter-spacing: .04em;
          backdrop-filter: blur(6px);
        }
      `}</style>
    </div>
  );
}
