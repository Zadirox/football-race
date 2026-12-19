import { expect, test, vi } from 'vitest';
import { createInviteAction, listInvitesAction } from '@/lib/actions/invites';
import { grantDiceAction } from '@/lib/actions/admin';
import { readFileSync } from 'node:fs';

const mocks = vi.hoisted(() => ({
  viewer: vi.fn(), list: vi.fn(), create: vi.fn(), grant: vi.fn(),
}));
vi.mock('@/lib/auth/session', () => ({ getViewer: mocks.viewer }));
vi.mock('@/lib/env', () => ({ hasDatabase: () => true, serverEnv: () => ({}) }));
vi.mock('@/lib/repo/invites', () => ({ listInvites: mocks.list, createInvite: mocks.create }));
vi.mock('@/lib/repo/admin-tools', () => ({ grantDice: mocks.grant }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

test.each([null, 'player', 'spectator'])('deny admin read and writes for %s', async role => {
  mocks.viewer.mockResolvedValue(role ? { role } : null);
  expect(await listInvitesAction()).toEqual([]);
  expect((await createInviteAction('Tester')).ok).toBe(false);
  expect((await grantDiceAction({ profileId: '00000000-0000-4000-8000-000000000001', tier: 'gold', count: 1, reason: 'test' })).ok).toBe(false);
  for (const fn of [mocks.list, mocks.create, mocks.grant]) expect(fn).not.toHaveBeenCalled();
});

test('admin reaches both invitation operations', async () => {
  mocks.viewer.mockResolvedValue({ role: 'admin' });
  mocks.list.mockResolvedValue([{ nickname: 'Tester' }]);
  mocks.create.mockResolvedValue({ nickname: 'Tester' });
  expect(await listInvitesAction()).toHaveLength(1);
  expect((await createInviteAction('Tester')).ok).toBe(true);
  expect(mocks.create).toHaveBeenCalledOnce();
});

test('admin page gates reads before starting privileged queries', () => {
  const page = readFileSync('app/(game)/admin/page.tsx', 'utf8');
  const guard = page.indexOf("if (viewer?.role !== 'admin') notFound()");
  expect(guard).toBeGreaterThan(page.indexOf('await getViewer()'));
  expect(guard).toBeGreaterThan(0);
  for (const call of ['loadSeasonSnapshot()', 'listPendingForAdmin()', 'listInvites()', 'listManualLineupBonusSlots()', 'listSyncMatchReviews(50)']) {
    expect(page.indexOf(call)).toBeGreaterThan(guard);
  }
});
