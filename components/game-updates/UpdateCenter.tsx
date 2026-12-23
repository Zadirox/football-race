'use client';
import { useEffect, useRef, useState } from 'react';
import { isRewardCinematicActive } from '../../lib/audio';
import { markGameUpdateSeenAction, claimGameUpdateAutoShowAction } from '@/lib/actions/game-updates';
import type { GameUpdate } from '../../lib/game/update-release-state';
import { winterStoryRoomFree } from '@/lib/ui/winter-story-room';
import { UpdatePresentation } from './UpdatePresentation';
import styles from './update-presentation.module.css';

type Release = GameUpdate & { seenAt?: string | null; publishedAtIso?: string | null };

const sessionShown = new Set<string>();
const sessionSeen = new Set<string>();
function sessionKey(profileId: string, releaseId: string, qa: boolean) {
  return `${qa ? 'qa' : 'real'}:${profileId}:${releaseId}`;
}
function rememberLocal(key: string) {
  sessionShown.add(key);
  sessionSeen.add(key);
  try { localStorage.setItem(key, '1'); } catch { /* memory fallback */ }
}
function hasLocalSeen(key: string) {
  if (sessionSeen.has(key) || sessionShown.has(key)) return true;
  try { return localStorage.getItem(key) === '1'; } catch { return sessionSeen.has(key); }
}
function isGameBusy() {
  if (typeof document === 'undefined') return true;
  if (document.hidden) return true;
  if (isRewardCinematicActive()) return true;
  if (document.body?.dataset.gameBusy === '1') return true;
  if (document.body?.dataset.arrivalPending === '1') return true;
  if (document.querySelector('[data-arrival-scene][open]')) return true;
  // Any open modal/dialog blocks auto presentation.
  if (!winterStoryRoomFree(document)) return true;
  return false;
}

export function UpdateCenter({ profileId, releases, automatic, qa = false }: {
  profileId: string; releases: readonly Release[]; automatic: boolean; qa?: boolean;
}) {
  const [active, setActive] = useState<Release>();
  const [manualOpen, setManualOpen] = useState(false);
  const [history, setHistory] = useState(false);
  const restoredFocus = useRef<HTMLButtonElement>(null);
  const [seenIds, setSeenIds] = useState<ReadonlySet<string>>(() => new Set(releases.filter((r) => r.seenAt).map((r) => r.id)));
  const activeRef = useRef<Release | undefined>(undefined);
  const autoAttempted = useRef(false);

  useEffect(() => {
    const sync = () => setSeenIds(new Set(releases.filter((r) => r.seenAt || hasLocalSeen(sessionKey(profileId, r.id, qa))).map((r) => r.id)));
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || releases.some(r => sessionKey(profileId, r.id, qa) === event.key)) sync();
    };
    sync();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [releases, profileId, qa]);

  const available = releases; // already server-filtered for normal mode; QA passes explicit list.
  const latest = available[0];

  function markSeen(release: Release) {
    const key = sessionKey(profileId, release.id, qa);
    rememberLocal(key);
    setSeenIds((prev) => (prev.has(release.id) ? prev : new Set([...prev, release.id])));
    if (qa) return;
    // Server is authoritative. Idempotent; safe to retry on next open.
    void markGameUpdateSeenAction(release.id).catch(() => { /* keep local seen to avoid nagging; server remains source on next load */ });
  }

  function openRelease(release: Release) {
    if (activeRef.current) return;
    activeRef.current = release;
    setManualOpen(true);
    setHistory(false);
    setActive(release);
  }

  function closeActive() {
    const current = activeRef.current;
    if (current) markSeen(current);
    activeRef.current = undefined;
    setActive(undefined);
    requestAnimationFrame(() => restoredFocus.current?.focus());
  }

  useEffect(() => {
    if (!automatic || !latest) return;
    if (autoAttempted.current) return;
    const key = sessionKey(profileId, latest.id, qa);
    if (hasLocalSeen(key) || seenIds.has(latest.id) || latest.seenAt) { autoAttempted.current = true; return; }

    let canceled = false;
    let retry: number | undefined;
    const attempt = () => {
      if (canceled || autoAttempted.current || activeRef.current) return;
      const currentKey = sessionKey(profileId, latest.id, qa);
      if (hasLocalSeen(currentKey) || latest.seenAt) { autoAttempted.current = true; if (retry) clearInterval(retry); return; }
      if (isGameBusy()) return;
      autoAttempted.current = true;
      if (retry) clearInterval(retry);
      // Coordinate same-origin tabs when Web Locks exist; otherwise best-effort.
      const show = async () => {
        if (canceled || activeRef.current) return;
        if (hasLocalSeen(currentKey)) return;
        if (!qa) {
          try {
            const claim = await claimGameUpdateAutoShowAction(latest.id);
            if (!claim.ok || !claim.claimed) {
              // Another context/device already claimed, or release unavailable.
              autoAttempted.current = true;
              // A claim on another tab/device does not mean the presentation was read.
              return;
            }
          } catch {
            // Fail closed to avoid double visual show across contexts.
            return;
          }
        }
        if (canceled || activeRef.current) return;
        if (hasLocalSeen(currentKey)) return;
        // Do not mark seen before actual presentation mount.
        activeRef.current = latest;
        setManualOpen(false);
        setHistory(false);
        setActive(latest);
      };
      if (navigator.locks?.request) {
        void navigator.locks.request(`footballrace:update-auto:${currentKey}`, { ifAvailable: true }, async (lock) => {
          if (!lock || canceled) return;
          await show();
        }).catch(() => { if (!canceled) void show(); });
      } else {
        void show();
      }
    };

    retry = window.setInterval(attempt, 2500);
    const timer = window.setTimeout(attempt, 700);
    return () => { canceled = true; clearTimeout(timer); if (retry) clearInterval(retry); };
  }, [automatic, latest, profileId, qa, seenIds]);

  // В нормальном интерфейсе пустой журнал не означает, что вход пропал.
  // Не показываем черновики: список всё так же формирует сервер.
  const hasUnread = available.some(issue => !issue.seenAt && !seenIds.has(issue.id));
  return <div className={styles.entry} data-update-center data-unread={hasUnread || undefined}>
    <button ref={restoredFocus} type="button" className="icon-btn" title="Что нового"
      aria-label={hasUnread ? 'Что нового: есть непрочитанные обновления' : 'Что нового'}
      aria-expanded={history} onClick={() => setHistory(v => !v)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 5h14v14H5zM8 9h8M8 12h8M8 15h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg><span className={styles.entryLabel}>Что нового</span>
      {hasUnread && <span className={styles.unreadDot} aria-hidden="true" />}
    </button>
    {history && !active && <div className={styles.history} role="group" aria-label="История обновлений">
      <div className={styles.historyHeading}><span>ФУТБОЛЬНЫЙ АЛЬМАНАХ</span><strong>Что нового</strong></div>
      <button type="button" onClick={() => { setHistory(false); restoredFocus.current?.focus(); }} aria-label="Закрыть список">×</button>
      {!available.length && <p className={styles.emptyHistory}>Опубликованных выпусков пока нет.</p>}
      {available.map((issue) => <button key={issue.id} type="button" onClick={() => openRelease(issue)}>
        <span>{issue.title}</span><small>{!issue.seenAt && !seenIds.has(issue.id) ? 'Новое · ' : ''}{issue.label}</small>
      </button>)}
    </div>}
    {active && <UpdatePresentation key={active.id} update={active} onClose={closeActive} trailerFromGesture={manualOpen} />}
  </div>;
}
