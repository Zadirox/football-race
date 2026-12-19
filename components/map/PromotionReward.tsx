'use client';

import { winterStoryRoomFree } from '@/lib/ui/winter-story-room';
import { useEffect, useId, useRef, useState } from 'react';
import { choosePromotionRewardAction } from '@/lib/actions/promotion-rewards';
import { winterDivisionArt } from '@/lib/game/winter-approved-art';
import { DICE_SIDES, DICE_TIER_LABEL } from '@/lib/game/dice';
import { listRacerDice, showRacerRewardScene } from '@/components/winter-promotions/RacerRewardScene';
import type { PromotionOfferView } from '@/lib/types';
import type { CityAudioMixer } from '@/components/winter-master/map-audio/CityAudioMixer';
import { usePromotionNotice } from './use-promotion-notice';
import styles from './promotion-notice.module.css';

const DIVISIONS: Record<PromotionOfferView['division'], string> = {
  professional: 'Профессионалы',
  master: 'Мастера',
  elite: 'Элита',
  legend: 'Легенды',
};

const CHEST_NAMES: Record<PromotionOfferView['division'], string> = {
  professional: 'Профессионал', master: 'Мастер', elite: 'Элита', legend: 'Легенда',
};

export function PromotionReward({ autoOpen, offer, onClaimed, winterAudio, triumphChestsEnabled = false, onOpenTriumph, onSequenceSettled }: {
  autoOpen: boolean;
  offer: PromotionOfferView;
  onClaimed: () => void;
  winterAudio?: CityAudioMixer | null;
  triumphChestsEnabled?: boolean;
  onOpenTriumph?: () => boolean;
  onSequenceSettled?: () => void;
}) {
 const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const presented = useRef(false);
  const claimInFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const dice = listRacerDice(offer);
  const notice = usePromotionNotice(dialog, offer, autoOpen && triumphChestsEnabled, onSequenceSettled);

  useEffect(() => {
    if (!autoOpen || presented.current || triumphChestsEnabled) return;
    const show = () => {
      const node = dialog.current;
      if (!node || presented.current) return;
      if (!winterStoryRoomFree(document)) return;
      node.showModal();
      presented.current = true;
    };
    const timer = window.setInterval(() => {
      show();
      if (presented.current || !dialog.current) window.clearInterval(timer);
    }, 350);
    return () => window.clearInterval(timer);
  }, [autoOpen, triumphChestsEnabled]);

  async function claimLegacy() {
    if (claimInFlight.current) return;
    claimInFlight.current = true;
    if (winterAudio) void winterAudio.unlock().catch(() => false);
    setBusy(true);
    setMessage(null);
    try {
      const result = await choosePromotionRewardAction({
        seasonId: offer.seasonId,
        chapter: offer.chapter,
        reward: 'racer_pack',
      });
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      dialog.current?.close();
      setConfirmed(true);
      if (!result.alreadyClaimed) {
        try { showRacerRewardScene(dice, winterAudio?.getCinematicAudioOutput()); } catch {}
      }
      onClaimed();
    } catch {
      setMessage('Не получилось. Попробуй ещё раз.');
    } finally {
      claimInFlight.current = false;
      setBusy(false);
    }
  }

  function openTriumph() {
    // The host lives outside this offer so a server refresh may remove the
    // trigger without unmounting the reward that is already being shown.
    if (!onOpenTriumph?.()) {
      setMessage('Сундук сейчас недоступен. Попробуй ещё раз.');
      return;
    }
    setMessage(null);
    if (winterAudio) void winterAudio.unlock().catch(() => false);
    dialog.current?.close();
  }

  if (confirmed) return null;

  return (
    <>
      <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => {
        if (!triumphChestsEnabled) {
          presented.current = true;
          dialog.current?.showModal();
          return;
        }
        setBusy(true);
        void notice.showManually().then((shown) => {
          if (!shown) setMessage('Не получилось открыть приглашение. Проверь «Сундуки и подарки» в Коллекции.');
          else setMessage(null);
        }).finally(() => setBusy(false));
      }}>
        Награждение
      </button>
      {message && !dialog.current?.open && <span className="sr-only" role="status">{message}</span>}
      <dialog ref={dialog} className={triumphChestsEnabled ? styles.notice : "promotion-dialog"} aria-labelledby={titleId} onClose={() => { notice.finish(); onSequenceSettled?.(); }} onCancel={(event) => {
        if (busy) event.preventDefault();
      }}>
        {triumphChestsEnabled ? (
          <header className={styles.banner}>
            <button type="button" className={styles.close} aria-label="Закрыть приглашение" onClick={() => dialog.current?.close()}>×</button>
            <p>{offer.chapter === 2 ? 'Открыта Зимняя столица' : 'Новая лига'}</p>
            <img className={styles.art} src={`/art/reward/chest-shelves/${offer.division}.webp`} alt="" aria-hidden="true" />
            <h2 id={titleId}>Сундук «{CHEST_NAMES[offer.division]}»</h2>
            <p className={styles.instructions}>Выбери одну награду из шести</p>
          </header>
        ) : (
          <>
            <p className="modal__eyebrow">Новая лига</p>
            <h2 className="modal__title" id={titleId}><img src={winterDivisionArt(offer.division)} alt="" width={42} height={42}
              style={{display:'inline-block',objectFit:'contain',verticalAlign:'middle',marginInlineEnd:'.45em'}} />
              {DIVISIONS[offer.division]}</h2>
          </>
        )}

        {!triumphChestsEnabled && (
          <>
            <h3>Набор гонщика</h3>
            <ul className="promotion-dialog__dice">
              {dice.map(({ tier, count }) => (
                <li key={tier}>{count} × {DICE_TIER_LABEL[tier]} кубик D{DICE_SIDES[tier]}</li>
              ))}
            </ul>
            <p className="modal__text">За повышение достаётся набор гонщика. Если окно не закрылось, награда сохранена.</p>
          </>
        )}

        {message && <p role="alert" style={{ color: '#ffcf99' }}>{message}</p>}

        <div className={triumphChestsEnabled ? styles.actions : "modal__actions"}>
          {triumphChestsEnabled ? (
            <button type="button" className={styles.open} onClick={openTriumph}>Открыть сундук</button>
          ) : (
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void claimLegacy()}>
              {busy ? 'Сохраняем…' : 'Получить набор гонщика'}
            </button>
          )}
          <button type="button" className={triumphChestsEnabled ? styles.later : "btn btn--ghost"} disabled={busy} onClick={() => dialog.current?.close()}>Позже</button>
        </div>
      </dialog>
    </>
  );
}
