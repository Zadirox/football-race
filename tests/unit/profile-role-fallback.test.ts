import { afterEach, describe, expect, it, vi } from 'vitest';

const stubs = vi.hoisted(() => ({
  authId: '00000000-0000-4000-8000-000000000001',
  authMissing: false,
  rows: [] as Array<{ data: null | { nickname: string; role: string }; error: null | object }>,
  lookups: 0,
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock('@/lib/env', () => ({ serverEnv: () => ({ supabaseUrl: 'http://127.0.0.1:8000', supabaseAnonKey: 'fixture' }) }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({
      data: { user: stubs.authMissing ? null : { id: stubs.authId } },
      error: stubs.authMissing ? new Error('test session absent') : null,
    }) },
    from: () => ({ select: () => ({ eq: () => ({
      maybeSingle: async () => { stubs.lookups++; return stubs.rows.shift() ?? { data: null, error: {} }; },
    }) }) }),
  }),
}));

import { getViewer } from '@/lib/auth/session';
const profile = (nickname: string, role: string) => ({ data: { nickname, role }, error: null });
const outage = { data: null, error: {} };

afterEach(() => {
  stubs.rows = [];
  stubs.authMissing = false;
  stubs.lookups = 0;
  vi.restoreAllMocks();
});

describe('authenticated viewer when role cannot be verified', () => {
  it('keeps only the old display name after both reads fail, even with cached player', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubs.rows = [profile('Verified player', 'player'), outage, outage];
    await expect(getViewer()).resolves.toMatchObject({ role: 'player' });
    await expect(getViewer()).resolves.toMatchObject({ nickname: 'Verified player', role: 'spectator' });
    expect(stubs.lookups).toBe(3);
  });

  it('uses the newly verified role instead of the previous role after a retry', async () => {
    stubs.rows = [profile('Before', 'player'), outage, profile('Now', 'spectator')];
    await expect(getViewer()).resolves.toMatchObject({ role: 'player' });
    await expect(getViewer()).resolves.toMatchObject({ nickname: 'Now', role: 'spectator' });
  });

  it('keeps a verified admin but never upgrades a subsequent fallback to admin', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubs.rows = [profile('Verified admin', 'admin'), outage, outage];
    await expect(getViewer()).resolves.toMatchObject({ role: 'admin' });
    await expect(getViewer()).resolves.toMatchObject({ nickname: 'Verified admin', role: 'spectator' });
  });

  it('does not use the cached identity without a current session', async () => {
    stubs.authMissing = true;
    await expect(getViewer()).resolves.toBeNull();
    expect(stubs.lookups).toBe(0);
  });
});
