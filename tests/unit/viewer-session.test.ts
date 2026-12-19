import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getViewer } from '@/lib/auth/session';

const mocked = vi.hoisted(() => ({
  getUser: vi.fn(),
  getSession: vi.fn(),
  from: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => [], set: vi.fn() }),
}));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: mocked.getUser, getSession: mocked.getSession },
    from: mocked.from,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:32190');
  vi.stubEnv('SUPABASE_ANON_KEY', 'unit-test-only');
  mocked.from.mockReturnValue({ select: () => ({ eq: mocked.eq }) });
  mocked.eq.mockReturnValue({ maybeSingle: mocked.maybeSingle });
});

afterEach(() => { vi.unstubAllEnvs(); });

test('an unverified browser session cannot authorize a game profile', async () => {
  mocked.getUser.mockResolvedValue({ data: { user: null }, error: new Error('Rejected by Auth') });
  expect(await getViewer()).toBeNull();
  expect(mocked.getUser).toHaveBeenCalledTimes(1);
  expect(mocked.getSession).not.toHaveBeenCalled();
  expect(mocked.from).not.toHaveBeenCalled();
});

test('profile lookup failure never reuses a privileged role', async () => {
  mocked.getUser.mockResolvedValue({ data: { user: { id: 'privileged' } }, error: null });
  mocked.maybeSingle.mockResolvedValueOnce({ data: { nickname: 'Admin', role: 'admin' } })
    .mockResolvedValue({ data: null, error: new Error('offline') });
  expect((await getViewer())?.role).toBe('admin');
  expect((await getViewer())?.role).not.toBe('admin');
});

test('the verified identity selects the correct game profile', async () => {
  mocked.getUser.mockResolvedValue({ data: { user: { id: 'auth-verified-player' } }, error: null });
  mocked.maybeSingle.mockResolvedValue({ data: { nickname: 'Winter tester', role: 'player' }, error: null });
  expect(await getViewer()).toEqual({ profileId: 'auth-verified-player', nickname: 'Winter tester', role: 'player' });
  expect(mocked.eq).toHaveBeenCalledOnce();
  expect(mocked.eq).toHaveBeenCalledWith('id', 'auth-verified-player');
});
