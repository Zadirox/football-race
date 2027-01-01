'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { removeLineupSlotAction, saveLineupSlotAction } from '@/lib/actions/lineups';
import { useLiveImpact } from '@/lib/bonus2/use-live-impact';
import { liveImpactLabel } from '@/lib/bonus2/live-view';
import { CardTile } from '@/components/cards/CardTile';
import league from './league-lineup.module.css';
import { Notice } from '@/components/ui/Panel';
import { teamDisplay } from '@/lib/data/team-names';
import { LINEUP_POINTS } from '@/lib/game/cards';
import { canLineupCardPlayMatch, isClubContestMatch, lineupCardTeamLabel } from '@/lib/game/lineup-eligibility';
import { RARITY_LABEL_RU, ROLE_LABEL_RU, teamFlag } from '@/lib/game/cards-ui';
import { makeLineupSlotKey, shouldApplySaveResult, type LineupAutosaveState } from '@/lib/game/lineup-autosave';
import type { LineupSlotKind, MatchLineupView, OwnedCardView } from '@/lib/types';

type Props = {
  matches: MatchLineupView[];
  ownedCards: OwnedCardView[];
  reviewSave?: (matchId:string, slot:LineupSlotKind, cardId:string|null)=>Promise<{ok:boolean;message:string}>;
};

const SLOTS: LineupSlotKind[] = ['OF1', 'OF2', 'GK'];

const SLOT_META: Record<LineupSlotKind, { title: string }> = {
  GK: { title: 'Вратарь' },
  OF1: { title: 'Полевой 1' },
  OF2: { title: 'Полевой 2' },
};

function kickoffLabel(iso: string): string {
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Moscow',
  });
}

function cardShort(card: OwnedCardView): string {
  const team = lineupCardTeamLabel(card);
  return `${card.playerName} · ${ROLE_LABEL_RU[card.roleGroup]} · ${card.rating}${team ? ` · ${team}` : ''}`;
}

function teamInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
  return letters || 'FC';
}

function TeamBadge({ name, logo }: { name: string; logo: string | null }) {
  if (logo) {
    return <img src={logo} alt="" className="team-badge" loading="lazy" />;
  }
  return <span className="team-badge team-badge--fallback" aria-hidden="true">{teamInitials(name)}</span>;
}

type SlotRuntime = {
  confirmedCardId: string;
  desiredCardId: string;
  state: LineupAutosaveState;
  error: string | null;
};

export function LineupsClient({ matches, ownedCards, reviewSave }: Props) {
  const [activeMatch,setActiveMatch]=useState(matches[0]?.matchId);
  const [editing,setEditing]=useState<{matchId:string;slot:LineupSlotKind}|null>(null);
  const picker=useRef<HTMLDialogElement>(null),returnTo=useRef<HTMLButtonElement|null>(null);
  const shown=matches.find(x=>x.matchId===activeMatch)??matches[0];
  const live=useLiveImpact(!reviewSave&&Boolean(shown),shown?.matchId);
  const [clock,setClock]=useState(0);
  useEffect(()=>{
    if(!shown||shown.locked)return;
    const wait=new Date(shown.kickoffUtc).getTime()-Date.now();
    if(wait<=0||!Number.isFinite(wait))return;
    const timer=setTimeout(()=>{setClock(Date.now());setEditing(null);},Math.min(wait+20,2_000_000_000));
    return()=>clearTimeout(timer);
  },[shown,clock]);
  const editMatch=editing?matches.find(x=>x.matchId===editing.matchId):undefined;
  useEffect(()=>{
    const d=picker.current;
    if(!editing||!d)return;
    d.showModal();
    return()=>{if(d.open)d.close();const trigger=returnTo.current;requestAnimationFrame(()=>{
     if(trigger?.isConnected&&!trigger.disabled)trigger.focus({preventScroll:true});
     else document.querySelector<HTMLElement>('[data-lineup-field-note]')?.focus({preventScroll:true});
    });};
  },[editing]);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const byMatchSelection = useMemo(() => {
    const map = new Map<string, Map<LineupSlotKind, string>>();
    for (const m of matches) {
      const slots = new Map<LineupSlotKind, string>();
      for (const s of m.slots) if (s.card) slots.set(s.slot, s.card.instanceId);
      map.set(m.matchId, slots);
    }
    return map;
  }, [matches]);

  const buildRuntime = useCallback((source: Map<string, Map<LineupSlotKind, string>>) => {
    const next: Record<string, SlotRuntime> = {};
    for (const m of matches) {
      for (const slot of SLOTS) {
        const key = makeLineupSlotKey(m.matchId, slot);
        const cardId = source.get(m.matchId)?.get(slot) ?? '';
        next[key] = { confirmedCardId: cardId, desiredCardId: cardId, state: 'idle', error: null };
      }
    }
    return next;
  }, [matches]);

  const [runtime, setRuntime] = useState<Record<string, SlotRuntime>>(() => buildRuntime(byMatchSelection));
  const runtimeRef = useRef(runtime);
  runtimeRef.current = runtime;

  const requestIdsRef = useRef<Record<string, number>>({});
  const queuesRef = useRef<Record<string, Promise<void>>>({});

  useEffect(() => {
    // Sync confirmed state from server refresh/initial load; keep in-flight slots intact.
    setRuntime((prev) => {
      const next = { ...prev };
      for (const m of matches) {
        for (const slot of SLOTS) {
          const key = makeLineupSlotKey(m.matchId, slot);
          const serverCardId = byMatchSelection.get(m.matchId)?.get(slot) ?? '';
          const cur = next[key];
          if (!cur) {
            next[key] = { confirmedCardId: serverCardId, desiredCardId: serverCardId, state: 'idle', error: null };
            continue;
          }
          if (cur.state === 'saving') continue;
          const desiredChangedLocally = cur.desiredCardId !== cur.confirmedCardId;
          if (desiredChangedLocally) continue;
          next[key] = { ...cur, confirmedCardId: serverCardId, desiredCardId: serverCardId, state: cur.state === 'error' ? 'error' : 'idle', error: cur.state === 'error' ? cur.error : null };
        }
      }
      return next;
    });
  }, [matches, byMatchSelection]);

  const selections = useMemo(() => {
    const map = new Map<string, Map<LineupSlotKind, string>>();
    for (const m of matches) {
      const slots = new Map<LineupSlotKind, string>();
      for (const slot of SLOTS) {
        const key = makeLineupSlotKey(m.matchId, slot);
        const cardId = runtime[key]?.desiredCardId ?? byMatchSelection.get(m.matchId)?.get(slot) ?? '';
        if (cardId) slots.set(slot, cardId);
      }
      map.set(m.matchId, slots);
    }
    return map;
  }, [matches, runtime, byMatchSelection]);

  const enqueueSave = useCallback((matchId: string, slot: LineupSlotKind, desiredCardId: string | null) => {
    const key = makeLineupSlotKey(matchId, slot);
    const requestId = (requestIdsRef.current[key] ?? 0) + 1;
    requestIdsRef.current[key] = requestId;
    setRuntime((prev) => {
      const cur = prev[key] ?? { confirmedCardId: '', desiredCardId: '', state: 'idle' as const, error: null };
      return { ...prev, [key]: { ...cur, desiredCardId: desiredCardId ?? '', state: 'saving', error: null } };
    });

    const prevPromise = queuesRef.current[key] ?? Promise.resolve();
    const run = prevPromise.catch(() => undefined).then(async () => {
      const latest = requestIdsRef.current[key] ?? 0;
      if (!shouldApplySaveResult({ requestId, latestRequestId: latest })) return;
      const res = reviewSave ? await reviewSave(matchId, slot, desiredCardId) : desiredCardId
        ? await saveLineupSlotAction({ matchId, slot, cardInstanceId: desiredCardId })
        : await removeLineupSlotAction({ matchId, slot });

      const stillLatest = requestIdsRef.current[key] ?? 0;
      if (!shouldApplySaveResult({ requestId, latestRequestId: stillLatest })) return;

      setRuntime((prev) => {
        const cur = prev[key];
        if (!cur) return prev;
        if (res.ok) {
          return { ...prev, [key]: { ...cur, confirmedCardId: desiredCardId ?? '', desiredCardId: desiredCardId ?? '', state: 'saved', error: null } };
        }
        return {
          ...prev,
          [key]: {
            ...cur,
            desiredCardId: cur.confirmedCardId,
            state: 'error',
            error: res.message,
          },
        };
      });
      setFeedback(res.ok ? { ok: true, message: res.message } : { ok: false, message: res.message });
      if (res.ok) {
        setTimeout(() => {
          setRuntime((prev) => {
            const cur = prev[key];
            if (!cur || cur.state !== 'saved') return prev;
            if ((requestIdsRef.current[key] ?? 0) !== requestId) return prev;
            return { ...prev, [key]: { ...cur, state: 'idle' } };
          });
        }, 1500);
      }
    });
    queuesRef.current[key] = run.catch(() => {
      if((requestIdsRef.current[key]??0)!==requestId)return;
      setRuntime(p=>p[key]?{...p,[key]:{...p[key],desiredCardId:p[key].confirmedCardId,state:'error',error:'Не удалось сохранить состав. Попробуй ещё раз.'}}:p);
    });
  }, [reviewSave]);

  const setSlot = useCallback((matchId: string, slot: LineupSlotKind, cardInstanceId: string) => {
    const key = makeLineupSlotKey(matchId, slot);
    const cur = runtimeRef.current[key];
    const prev = cur?.desiredCardId ?? '';
    if (prev === cardInstanceId) return;
    if (!cardInstanceId) {
      enqueueSave(matchId, slot, null);
      return;
    }
    enqueueSave(matchId, slot, cardInstanceId);
  }, [enqueueSave]);

  const clear = useCallback((matchId: string, slot: LineupSlotKind) => {
    enqueueSave(matchId, slot, null);
  }, [enqueueSave]);

  const eligibleCards = useCallback((match: MatchLineupView, slot: LineupSlotKind) => {
    const selectedInMatch = new Set(
      (['GK', 'OF1', 'OF2'] as LineupSlotKind[])
        .filter((s) => s !== slot)
        .map((s) => selections.get(match.matchId)?.get(s))
        .filter(Boolean) as string[],
    );
    return ownedCards.filter((c) => {
      if (selectedInMatch.has(c.instanceId)) return false;
      if (slot === 'GK' && c.roleGroup !== 'GK') return false;
      if (slot !== 'GK' && c.roleGroup === 'GK') return false;
      return canLineupCardPlayMatch(c, {
        homeName: match.homeName,
        awayName: match.awayName,
        leagueCode: match.leagueCode ?? null,
      });
    });
  }, [ownedCards, selections]);

  if (!shown) return <Notice tone="info">Пока нет матчей, для которых можно выставить состав.</Notice>;

  const home=teamDisplay(shown.homeName),away=teamDisplay(shown.awayName);
  const locked=shown.locked||new Date(shown.kickoffUtc).getTime()<=Date.now();
  const isClub=isClubContestMatch({leagueCode:shown.leagueCode??null});
  const editOptions=editing&&editMatch?eligibleCards(editMatch,editing.slot):[];
  const editKey=editing?makeLineupSlotKey(editing.matchId,editing.slot):'';
  const editSelected=runtime[editKey]?.desiredCardId;
  const stillEditable=editMatch&&!editMatch.locked&&new Date(editMatch.kickoffUtc).getTime()>Date.now();
  function commit(id:string|null){
    if(!editing||!editMatch||editMatch.locked||new Date(editMatch.kickoffUtc).getTime()<=Date.now())return;
    if(id!==null&&!eligibleCards(editMatch,editing.slot).some(x=>x.instanceId===id))return;
    if(id!==null)setSlot(editMatch.matchId,editing.slot,id);else clear(editMatch.matchId,editing.slot);
    setEditing(null);
  }
  return <div className={league.clubhouse}>
    {feedback&&!feedback.ok&&<Notice tone="danger">{feedback.message}</Notice>}
    <div className={league.ticker}>
      {matches.length>1&&<label>Матч<select value={shown.matchId} onChange={e=>setActiveMatch(e.target.value)}>
       {matches.map(m=><option key={m.matchId} value={m.matchId}>{kickoffLabel(m.kickoffUtc)} · {teamDisplay(m.homeName).name} — {teamDisplay(m.awayName).name}</option>)}
      </select></label>}
      <details className={league.terms}><summary>Как начисляется бонус</summary>
       <p>Один вратарь и до двух полевых. Бонус за игрока: 10, 20, 30 или 40 очков в зависимости от редкости и выполнения условия бонуса. Изменения сохраняются автоматически.</p>
      </details>
    </div>
    <section className={league.arena} aria-label="Состав на выбранный матч">
      <header className={league.match}>
       <span className={league.team}>{home.name}{isClub?<TeamBadge name={home.name} logo={shown.homeLogo??null}/>:<span aria-hidden="true">{teamFlag(home.name,null)}</span>}</span>
       <span className={league.matchInfo}><strong>{isClub?'Клубный матч':'Матч сборных'}</strong>
        <time dateTime={shown.kickoffUtc}>{kickoffLabel(shown.kickoffUtc)} МСК</time></span>
       <span className={league.team}>{isClub?<TeamBadge name={away.name} logo={shown.awayLogo??null}/>:<span aria-hidden="true">{teamFlag(away.name,null)}</span>}{away.name}</span>
      </header>
      <div className={league.pitch} aria-label="Слоты состава">
       {SLOTS.map((slot)=>{
        const slotState=shown.slots.find(x=>x.slot===slot);
        const rt=runtime[makeLineupSlotKey(shown.matchId,slot)];
        const chosen=rt?.desiredCardId??slotState?.card?.instanceId;
        const card=chosen?ownedCards.find(x=>x.instanceId===chosen)??slotState?.card:null;
        const stance=SLOT_META[slot];
        const saving=rt?.state==='saving';
        const options=eligibleCards(shown,slot);
        const empty=card===null||card===undefined;
        const impact=live.find(i=>i.cardId===card?.instanceId && i.state!=='scheduled');
        const note=rt?.error??(saving?'Сохраняем…':rt?.state==='saved'?'Сохранено':slotState?.bonusAwarded?`Начислено +${slotState.bonusPoints??0}`:slotState?.bonusMethod?'Бонус не начислен':card?`До +${LINEUP_POINTS[card.rarity]} очков`:options.length?`${options.length} в запасе`:'Нет подходящих карт');
        return <div className={league.position} key={slot} data-slot={slot}>
         <span className={league.positionName}>{stance.title}</span>
         <button type="button" className={league.cardControl} disabled={locked||saving||(empty&&options.length===0)}
          aria-label={`${stance.title}: ${card?locked?card.playerName:`заменить ${card.playerName}`:'выбрать карточку'}`}
          aria-haspopup={locked?undefined:'dialog'} onClick={e=>{returnTo.current=e.currentTarget;setEditing({matchId:shown.matchId,slot});}}>
          {card?<CardTile card={card} size="sm" palette="lux" interactive={false}/>:<span className={league.emptyCard}>
            <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 8h30v24H5z M13 16h14v16m-7-10v7m-3.5-3.5h7"/></svg>
            {locked?'Слот пуст':'Выбрать карту'}
          </span>}
         </button>
         <span className={league.saveNote} data-state={rt?.state} aria-live="polite">{impact&&!saving&&!rt?.error?liveImpactLabel(impact):note}</span>
        </div>;
       })}
      </div>
      <footer data-lineup-field-note tabIndex={-1} className={league.fieldNote} data-locked={locked}>
       <span aria-hidden="true">{locked?'◆':'◈'}</span>
       {locked?'Матч начался. Состав зафиксирован.':'Нажми на позицию, чтобы выбрать игрока. Состав сохраняется автоматически.'}
      </footer>
    </section>
    {editing&&editMatch&&<dialog className={league.picker} ref={picker} aria-labelledby="league-lineup-picker-title" onCancel={e=>{e.preventDefault();setEditing(null);}}>
      <header className={league.pickerHeader}>
       <div><h3 id="league-lineup-picker-title">{SLOT_META[editing.slot].title} · запас</h3><p>Только подходящие игроки из твоей коллекции.</p></div>
       <button className={league.close} type="button" aria-label="Закрыть выбор состава" onClick={()=>setEditing(null)}>×</button>
      </header>
      <div className={league.chooseGrid}>
       {editOptions.length===0?<p>Нет доступных замен для этой позиции.</p>:editOptions.map(c=><button type="button" className={league.chooseTile} key={c.instanceId} aria-label={`Выбрать ${cardShort(c)}`} aria-pressed={c.instanceId===editSelected} disabled={!stillEditable} onClick={()=>commit(c.instanceId)}>
        <CardTile card={c} size="sm" palette="lux" interactive={false}/>
        <strong className={league.chooseName}>{c.playerName}</strong><span>{RARITY_LABEL_RU[c.rarity]} · до +{LINEUP_POINTS[c.rarity]}</span></button>)}
      </div>
      <footer className={league.pickerActions}>
       {editSelected&&stillEditable&&<button type="button" className={league.remove} onClick={()=>commit(null)}>Убрать из состава</button>}
       <button className={league.remove} type="button" onClick={()=>setEditing(null)}>К составу</button>
      </footer>
    </dialog>}
  </div>;
}
