/** Public UI recovery. These codes do not describe the exact database error. */
export type ScoutReadback = 'completed' | 'pending' | 'available' | 'unavailable' | 'unreadable';

export function scoutMutationNotice(code: unknown, state: ScoutReadback, disconnected = false): string | undefined {
  // A verified terminal/pending response is shown from its own data, never from a mutation error.
  if (state === 'completed') return undefined;
  if (state === 'pending') {
    if (code === 'INVALID_INPUT' || code === 'DRAFT_STATE_STALE') return 'Подтверждение не прошло. Сверь сохранённые досье и выбери снова.';
    return undefined;
  }
  if (state === 'unavailable') return 'Этот сундук сейчас недоступен. Вернись к наградам и проверь его состояние.';
  if (state === 'available' && code === 'DRAFT_POOL_UNAVAILABLE') return 'В этой коллекции сейчас недостаточно новых карточек. Выбери другую коллекцию или награду.';
  if (state === 'available' && code === 'DRAFT_RIGHT_UNAVAILABLE') return 'Право на эту награду за повышение не подтверждено. Сундук не изменён.';
  if (state === 'available' && code === 'DRAFT_STATE_STALE') return 'Состояние сундука изменилось. Награда не выдана; проверь доступные варианты.';
  if (state === 'available') return 'Сундук всё ещё ждёт выбора. Можно выбрать коллекцию или другую награду.';
  return disconnected
    ? 'Связь прервалась, состояние сундука не удалось проверить. Выдачу не повторяли. Вернись к наградам, чтобы сверить результат.'
    : 'Не удалось проверить состояние сундука. Выдачу не повторяли. Вернись к наградам, чтобы сверить результат.';
}
