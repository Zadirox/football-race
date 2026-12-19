import { describe, expect, it } from 'vitest';
import { scoutMutationNotice } from '@/lib/game/scout-draft-recovery';

describe('scout draft public recovery', () => {
  it('reports the verified state, not the failed transport claim', () => {
    expect(scoutMutationNotice('CONFLICT_RETRY', 'completed', true)).toBeUndefined();
    expect(scoutMutationNotice('CONFLICT_RETRY', 'pending', true)).toBeUndefined();
    expect(scoutMutationNotice('DRAFT_STATE_STALE', 'pending')).toMatch(/сохранённые досье/);
    expect(scoutMutationNotice('CONFLICT_RETRY', 'unreadable', true)).toMatch(/не удалось проверить/);
  });
  it('distinguishes an exhausted collection from missing rights and a stale choice', () => {
    expect(scoutMutationNotice('DRAFT_POOL_UNAVAILABLE', 'available')).toMatch(/недостаточно новых карточек/);
    expect(scoutMutationNotice('DRAFT_RIGHT_UNAVAILABLE', 'available')).toMatch(/Право.*не подтверждено/);
    expect(scoutMutationNotice('DRAFT_STATE_STALE', 'available')).toMatch(/Состояние сундука изменилось/);
    expect(scoutMutationNotice(undefined, 'unavailable')).toMatch(/недоступен/);
    expect(scoutMutationNotice(undefined, 'unreadable')).not.toMatch(/выбор сохранён/i);
  });
});
