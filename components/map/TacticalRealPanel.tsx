'use client';

import { useMemo, useState, useTransition } from 'react';
import type { TacticalItem } from '@/lib/game/tactical-inventory';
import type { SeasonSnapshot } from '@/lib/types';

type Props = {
  selected: TacticalItem | null;
  selectedCount: number;
  isMine: boolean;
  myProfileId: string;
  myEffects: string[];
  players: SeasonSnapshot['players'];
  tacticalState: NonNullable<SeasonSnapshot['tacticalState']>;
  onToggleAutoShield: (enabled: boolean) => Promise<void>;
  onUseCleanse: (effectCode: string) => Promise<void>;
  onUseTrip: (targetProfileId: string) => Promise<void>;
};

const EFFECT_LABELS: Record<string, string> = {
  gazon: 'Скользкий газон',
  yellow_card: 'Жёлтая карточка',
  press_trap: 'Прессинг-ловушка',
  dirty_time: 'Грязное время',
  broken_boot: 'Сломанный бутс',
  tribune_panic: 'Паника на трибунах',
  cursed_boot: 'Проклятая бутса',
  trip_penalty: 'Подножка (-1 к следующему броску)',
  freeze: 'Заморозка',
};

const REMOVABLE = new Set(Object.keys(EFFECT_LABELS));

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' });
}

export function TacticalRealPanel(props: Props) {
  const [pending, startTransition] = useTransition();
  const [targetId, setTargetId] = useState('');
  const [effectCode, setEffectCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const removableMine = useMemo(() => props.myEffects.filter((e) => REMOVABLE.has(e)), [props.myEffects]);
  const frozen = props.myEffects.includes('freeze');
  const targets = useMemo(
    () => props.players.filter((p) => !p.isMe && p.role !== 'spectator' && !p.finishedAt),
    [props.players],
  );

  // The committed refresh can remove the selected effect or make a target
  // ineligible while the tray is still open. Keep the form faithful to its
  // current options and never leave a confirmation for a disappeared choice.
  const availableEffect = removableMine.includes(effectCode) && (!frozen || effectCode === 'freeze') ? effectCode : '';
  const availableTarget = targets.some(({profileId}) => profileId === targetId) ? targetId : '';
  const selected = props.selected;
  const canManual = props.tacticalState.canUseManualNow;
  const limitHint = !canManual
    ? (props.tacticalState.rollIntervalBlocked
      ? 'Сейчас ручное применение недоступно: между двумя завершёнными бросками можно использовать только один предмет.'
      : 'Сейчас ручное применение недоступно: лимит 2 предмета за 24 часа исчерпан.')
    : null;

  async function run(fn: () => Promise<void>) {
    setMsg(null);
    startTransition(async () => {
      try {
        await fn();
        setConfirm('');
        setMsg('Действие применено.');
      } catch (e) {
        setMsg(e instanceof Error ? e.message : 'Не удалось выполнить действие.');
      }
    });
  }

  return (
    <section aria-label="Применение и история тактики" style={{ marginTop: 12, borderTop: '1px solid #49697a', paddingTop: 12, display: 'grid', gap: 10 }}>
      <div>
        <strong>Автощит</strong>
        <div style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>
          По умолчанию включён. Отменяет один фактический откат назад и тратит один предмет «Щит» из инвентаря.
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
          <input
            type="checkbox"
            checked={props.tacticalState.autoShieldEnabled}
            disabled={pending}
            onChange={(e) => void run(() => props.onToggleAutoShield(e.currentTarget.checked))}
          />
          Использовать щит автоматически
        </label>
      </div>

      <div style={{ fontSize: 13, opacity: 0.9 }}>
        <div>Ручных применений за 24 часа: {props.tacticalState.manualUsesIn24h} / 2 (осталось: {props.tacticalState.manualLimitRemaining}).</div>
        <div>Последнее ручное применение: {fmtDate(props.tacticalState.lastManualUseAt)}</div>
        <div>Последний завершённый бросок: {fmtDate(props.tacticalState.lastCompletedRollAt)}</div>
        {limitHint ? <div style={{ color: '#f3c9a0' }}>{limitHint}</div> : null}
        {frozen ? <div style={{ color: '#f3c9a0' }}>Вы заморожены. Сейчас вручную можно применить только «Очищение» на эффект «Заморозка».</div> : null}
      </div>

      {props.isMine && selected === 'cleanse' && props.selectedCount > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <strong>Применить «Очищение»</strong>
          <label style={{ display: 'grid', gap: 4 }}>
            <span>Какой эффект снять</span>
            <select value={availableEffect} onChange={(e) => { setEffectCode(e.target.value); setConfirm(''); }}>
              <option value="">Выберите эффект</option>
              {removableMine.map((code) => (
                <option key={code} value={code} disabled={frozen && code !== 'freeze'}>
                  {EFFECT_LABELS[code] ?? code}{frozen && code !== 'freeze' ? ' (недоступно во время заморозки)' : ''}
                </option>
              ))}
            </select>
          </label>
          {removableMine.length === 0 && <div style={{ fontSize: 13, opacity: 0.85 }}>Снимаемых негативных эффектов нет.</div>}
          {availableEffect && confirm !== `cleanse:${availableEffect}` && (
            <button type="button" className="btn" disabled={pending || !canManual} onClick={() => setConfirm(`cleanse:${availableEffect}`)}>
              Подтвердить выбор эффекта
            </button>
          )}
          {availableEffect && confirm === `cleanse:${availableEffect}` && (
            <button type="button" className="btn btn--primary" disabled={pending || !canManual} onClick={() => void run(() => props.onUseCleanse(availableEffect))}>
              Применить «Очищение»
            </button>
          )}
        </div>
      )}

      {props.isMine && selected === 'trip' && props.selectedCount > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <strong>Применить «Подножку»</strong>
          <label style={{ display: 'grid', gap: 4 }}>
            <span>Цель (действующий соперник)</span>
            <select value={availableTarget} onChange={(e) => { setTargetId(e.target.value); setConfirm(''); }}>
              <option value="">Выберите соперника</option>
              {targets.map((p) => (
                <option key={p.profileId} value={p.profileId}>{p.nickname}</option>
              ))}
            </select>
          </label>
          {targets.length === 0 && <div style={{ fontSize: 13, opacity: 0.85 }}>Нет доступных целей.</div>}
          <div style={{ fontSize: 12, opacity: 0.8 }}>Эффект: -1 к итоговому следующему броску цели (минимум 1). Не складывается. После применения у цели иммунитет 24 часа.</div>
          {availableTarget && confirm !== `trip:${availableTarget}` && (
            <button type="button" className="btn" disabled={pending || !canManual || frozen} onClick={() => setConfirm(`trip:${availableTarget}`)}>
              Подтвердить цель
            </button>
          )}
          {availableTarget && confirm === `trip:${availableTarget}` && (
            <button type="button" className="btn btn--primary" disabled={pending || !canManual || frozen} onClick={() => void run(() => props.onUseTrip(availableTarget))}>
              Применить «Подножку»
            </button>
          )}
        </div>
      )}

      {props.isMine && selected === 'second-chance' && props.selectedCount > 0 && (
        <div style={{ fontSize: 13, opacity: 0.9 }}>
          «Второй шанс» предлагается автоматически перед обычным броском, когда предмет и лимит доступны. На окне выбора будет 10 секунд.
        </div>
      )}

      {props.isMine && selected === 'shield' && props.selectedCount > 0 && (
        <div style={{ fontSize: 13, opacity: 0.9 }}>
          «Щит» срабатывает автоматически при фактическом откате назад (если переключатель включён). Ручная кнопка не нужна.
        </div>
      )}

      {msg && <p role="status" style={{ margin: 0, fontSize: 13 }}>{msg}</p>}

      <details>
        <summary style={{ cursor: 'pointer' }}>История и уведомления</summary>
        <div style={{ marginTop: 8, display: 'grid', gap: 8, fontSize: 12 }}>
          <div>
            <strong>Уведомления</strong>
            {props.tacticalState.notifications.length === 0 ? <div>Пока пусто.</div> : (
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {props.tacticalState.notifications.slice(0, 8).map((n) => (
                  <li key={n.id}>
                    {new Date(n.createdAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })} — {n.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <strong>История</strong>
            {props.tacticalState.history.length === 0 ? <div>Пока пусто.</div> : (
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {props.tacticalState.history.slice(0, 10).map((h) => {
                  const targetName = h.targetProfileId ? (props.players.find((p) => p.profileId === h.targetProfileId)?.nickname ?? 'соперник') : null;
                  const who = targetName && h.targetProfileId !== props.myProfileId ? ` → ${targetName}` : '';
                  const incoming = h.targetProfileId === props.myProfileId && h.profileId !== props.myProfileId ? ' (по вам)' : '';
                  const label = ({ 'shield':'Щит', 'second-chance':'Второй шанс', 'cleanse':'Очищение', 'trip':'Подножка' } as Record<string,string>)[h.item] ?? h.item;
                  const kindLabel = ({ manual_use:'применён', auto_shield:'сработал автоматически', second_chance_reroll:'переброс', second_chance_keep:'оставлен результат', second_chance_timeout:'время вышло, оставлен первый результат' } as Record<string,string>)[h.actionKind] ?? h.actionKind;
                  return <li key={h.id}>{new Date(h.createdAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })} — {label}: {kindLabel}{who}{incoming}</li>;
                })}
              </ul>
            )}
          </div>
          <div>
            <strong>Статистика применений (сезон)</strong>
            <div>
              Щит: {props.tacticalState.appliedCounts['shield'] ?? 0} · Второй шанс: {props.tacticalState.appliedCounts['second-chance'] ?? 0} · Очищение: {props.tacticalState.appliedCounts['cleanse'] ?? 0} · Подножка: {props.tacticalState.appliedCounts['trip'] ?? 0}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
