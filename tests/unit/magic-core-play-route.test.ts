import { afterEach, expect, test, vi } from 'vitest';
import { POST } from '@/app/api/winter-trials/magic-core/play/route';
import { playMagicCoreTrialAction } from '@/lib/actions/winter-trials';

vi.mock('@/lib/actions/winter-trials', () => ({
  playMagicCoreTrialAction: vi.fn(async () => ({ ok: false, code: 'AUTH_REQUIRED' })),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

const publicUrl = 'https://football-race.onrender.com';

function request(headers: Record<string, string>) {
  return new Request('http://localhost:10000/api/winter-trials/magic-core/play', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ attemptId: 'a1100000-0000-4000-8000-000000000033' }),
  });
}

test('allows the exact public Render origin behind TLS termination without Fetch Metadata', async () => {
  vi.stubEnv('RENDER_EXTERNAL_URL', publicUrl);
  const response = await POST(request({ Origin: publicUrl }));
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toMatchObject({ ok: false, code: 'AUTH_REQUIRED' });
  expect(playMagicCoreTrialAction).toHaveBeenCalledOnce();
});

test.each([
  { Origin: 'https://other.example' },
  { Origin: 'http://football-race.onrender.com' },
  { Origin: 'http://localhost:10000' },
  { Origin: publicUrl, 'Sec-Fetch-Site': 'cross-site' },
])('rejects unauthorized origins before checking the session (%j)', async (headers) => {
  vi.stubEnv('RENDER_EXTERNAL_URL', publicUrl);
  expect((await POST(request(headers as Record<string, string>))).status).toBe(403);
  expect(playMagicCoreTrialAction).not.toHaveBeenCalled();
});
