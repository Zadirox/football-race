import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionMissingError } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { updateSession } from '@/lib/auth/middleware';

vi.mock('@supabase/ssr', () => ({ createServerClient: vi.fn() }));
vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ supabaseUrl: 'http://127.0.0.1:32635', supabaseAnonKey: 'fixture-only' }),
}));

const browser = {
  accept: 'text/html,application/xhtml+xml',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-dest': 'document',
};
const missing = { data: { user: null }, error: new AuthSessionMissingError() };
const mockClient = vi.mocked(createServerClient);
function response(data: unknown, clearCookie = false) {
  mockClient.mockImplementation((_url, _key, options) => ({
    auth: { getUser: async () => {
      if (clearCookie) {
        // The SDK may remove an empty/stale session while verifying it.
        const cookies = options.cookies as { setAll(items: Array<{ name: string; value: string; options: { path: string; maxAge: number; httpOnly: boolean } }>): void };
        cookies.setAll([{ name: 'sb-fixture-auth-token', value: '', options: { path: '/', maxAge: 0, httpOnly: true } }]);
      }
      return data;
    } },
  }) as unknown as ReturnType<typeof createServerClient>);
}

describe('no-session document navigation to the own profile', () => {
  beforeEach(() => {
    mockClient.mockReset();
    response(missing);
  });

  it('redirects an ordinary browser GET before streaming and preserves cookies cleared by Supabase', async () => {
    response(missing, true);
    // NextURL canonicalizes IPv4 loopback to localhost in middleware; use
    // that same supported origin when checking the exact redirect value.
    const result = await updateSession(new NextRequest('http://localhost:32640/profile/me?unused=1', { headers: browser }));
    expect(result.status).toBe(307);
    expect(result.headers.get('location')).toBe('http://localhost:32640/login');
    expect(result.cookies.get('sb-fixture-auth-token')).toMatchObject({ value: '', path: '/', maxAge: 0, httpOnly: true });
  });

  it.each([
    ['/profile/me', 'HEAD', {}],
    ['/profile/me', 'POST', {}],
    ['/profile/me', 'GET', { rsc: '1' }],
    ['/profile/me', 'GET', { 'next-router-prefetch': '1' }],
    ['/profile/me', 'GET', { 'next-router-segment-prefetch': '/profile/me' }],
    ['/profile/me', 'GET', { 'sec-purpose': 'prefetch' }],
    ['/profile/me', 'GET', { 'sec-fetch-mode': 'cors' }],
    ['/profile/me', 'GET', { 'sec-fetch-dest': 'iframe' }],
    ['/profile/me?_rsc=token', 'GET', {}],
    ['/profile/public-id', 'GET', {}],
    ['/collection', 'GET', {}],
  ] as const)('leaves %s %s and request mode unchanged', async (path, method, headers) => {
    const merged = new Headers(browser);
    for (const [key, value] of Object.entries(headers)) if (typeof value === 'string') merged.set(key, value);
    const result = await updateSession(new NextRequest('http://127.0.0.1:32640' + path, { method, headers: merged }));
    expect(result.headers.get('location')).toBeNull();
  });

  it.each([
    { data: { user: { id: 'verified-fixture' } }, error: null },
    { data: { user: null }, error: new Error('Temporary service issue') },
  ])('does not redirect a verified or indeterminate session', async (data) => {
    response(data);
    const result = await updateSession(new NextRequest('http://127.0.0.1:32640/profile/me', { headers: browser }));
    expect(result.headers.get('location')).toBeNull();
  });
});
