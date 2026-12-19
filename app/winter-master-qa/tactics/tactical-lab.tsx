'use client';

import { useCallback, useRef, useState } from 'react';
import type { TacticalPresentation, TacticalPresentationIntent, TacticalPresentationReceipt } from '@/lib/game/tactical-presentation';
import type { PlayerView } from '@/lib/types';
import { TacticalInventory } from '@/components/map/TacticalInventory';
import { TacticalUseStage } from '@/components/winter-tactics/TacticalUseStage';

const visual = {
  source: 'local-preview',
  sequences: {
    shield: { kind: 'ready', confirmation: 'Проиграть сцену защиты. Момент боевого срабатывания здесь не определяется.' },
    'second-chance': { kind: 'ready', confirmation: 'Проиграть подтверждение переброса. Показ новой грани кубика не входит в эту тренировку.' },
    cleanse: { kind: 'target', legend: 'Образец отрицательного эффекта', confirmation: 'Проиграть сцену Очищения для выбранного образца.',
      options: [{ token: 'preview-effect', label: 'Демонстрационная метка', detail: 'Не связана с эффектом в игре' }] },
    trip: { kind: 'target', legend: 'Образец цели', confirmation: 'Проиграть сцену Подножки. Игровая цель и следующий бросок не изменятся.',
      options: [{ token: 'preview-rival', label: 'Демонстрационный соперник', detail: 'Не связан с участником игры' }] },
  },
} satisfies TacticalPresentation;

const outputs: Record<TacticalPresentationIntent['item'], { heading: string; detail: string; notice: string }> = {
  shield: { heading: 'Защита сработала', detail: 'Образец сигнала защиты от отката.', notice: 'Личное уведомление владельцу Щита.' },
  'second-chance': { heading: 'Повтор разрешён', detail: 'Образец сигнала переброса. Новое число не генерировалось.', notice: 'Личное уведомление игроку о перебросе.' },
  cleanse: { heading: 'Метка снята', detail: 'Образец снятия выбранного эффекта. Никакого игрового эффекта не было.', notice: 'Личное уведомление игроку об Очищении.' },
  trip: { heading: 'Метка поставлена', detail: 'Образец предупреждения перед следующим броском. Игровой модификатор не применён.', notice: 'Образец личного уведомления получателю Подножки.' },
};

function useTacticalLab() {
  const [rejected, setRejected] = useState(false);
  const counter = useRef(0);
  const submit = useCallback(async (intent: TacticalPresentationIntent): Promise<TacticalPresentationReceipt> => {
    const eventId = `visual-practice-${++counter.current}`;
    const output = outputs[intent.item];
    if (rejected) return { source: 'local-preview', eventId, item: intent.item, kind: 'rejected', heading: 'Сцена недоступна',
      detail: 'Это макет серверного отказа. Причина и ограничения определяются сервером, когда механика будет подключена.' };
    return { source: 'local-preview', eventId, item: intent.item, kind: 'played', heading: output.heading, detail: output.detail,
      notice: { audience: 'viewer', title: 'Личное уведомление · макет', text: output.notice } };
  }, [rejected]);
  return { view: visual, submit, reject: <label><input type="checkbox" checked={rejected}
    onChange={event => setRejected(event.currentTarget.checked)} /> Проверить отказ</label> };
}

export function TacticalPreviewLab() {
  const { view, submit, reject } = useTacticalLab();
  return <TacticalUseStage view={view} submit={submit} toolbar={reject} />;
}

const home: PlayerView = {
  profileId: 'tactical-local-viewer', nickname: 'Демонстрационный игрок', avatarUrl: null, role: 'player',
  position: 81, finishedAt: null, points: 0, answered: 0, correct: 0, effects: [],
  dice: { wood: 0, bronze: 0, silver: 0, gold: 0 }, lastAction: null, isMe: true,
  favoriteClub: null, favoriteNationalTeam: null, favoritePlayer: null,
};
const visitor: PlayerView = { ...home, profileId: 'tactical-local-opponent', nickname: 'Демонстрационный соперник', isMe: false };

export function TacticalInventoryLab() {
  const { view, submit, reject } = useTacticalLab();
  return <main style={{padding:'1rem'}}>
    <a href="/winter-master-qa/equipment">← К макету коллекции</a>
    <h1>Проверка тактического инвентаря</h1>
    <p>Локальный макет. Сцена применения не расходует предмет, не меняет бросок и не уведомляет настоящих игроков.</p>
    <div style={{display:'flex', alignItems:'center', flexWrap:'wrap', gap:'1rem'}}>
      <TacticalInventory players={[home, visitor]} inventories={{
        [home.profileId]: ['shield', 'shield', 'second-chance', 'cleanse', 'trip'],
        [visitor.profileId]: ['shield'],
      }} usePresentation={{ view, submit }} />
      {reject}
    </div>
  </main>;
}
