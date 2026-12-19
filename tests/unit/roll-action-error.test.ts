import { beforeEach, expect, test, vi } from 'vitest';
import { submitRollAction } from '@/lib/actions/game';

const mocks = vi.hoisted(() => ({ begin: vi.fn(), revalidate: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidate, unstable_cache: (fn: unknown) => fn }));
vi.mock('@/lib/db', () => ({ db: () => ({ begin: mocks.begin }) }));
vi.mock('@/lib/auth/session', () => ({
  getViewer: async () => ({ profileId: 'player', nickname: 'Player', role: 'player' }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('DATABASE_URL', 'postgres://localhost:5432/unused-unit-test');
});

test('unrelated transaction conflict is an error, not a confirmed roll', async () => {
  mocks.begin.mockRejectedValueOnce({ code: '23505', constraint: 'other_unique_constraint' });
  const result = await submitRollAction({
    matchdayId: '69575c4d-6dca-49b3-a3d0-c69b596192f4',
    idempotencyKey: 'fe75cc6b-9948-49ba-88ba-db9d56eff84f',
    tier: 'wood',
  });
  expect(result).toMatchObject({ ok: false, code: 'CONFLICT_RETRY' });
  expect(mocks.revalidate).not.toHaveBeenCalled();
});

test('missing matchday stops before the transaction', async () => {
  expect(await submitRollAction({ matchdayId: '', tier: 'wood' }))
    .toMatchObject({ ok: false, code: 'MATCHDAY_NOT_READY' });
  expect(mocks.begin).not.toHaveBeenCalled();
});
