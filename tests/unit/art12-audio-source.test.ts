import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  db: vi.fn(),
  viewer: vi.fn(),
}));
vi.mock('@/lib/db', () => ({ db: () => deps.db }));
vi.mock('@/lib/env', () => ({ hasDatabase: () => true }));
vi.mock('@/lib/auth/session', () => ({ getViewer: deps.viewer }));

import { GET, HEAD } from '@/app/audio/secret-wish/[asset]/route';

const request = new Request('http://localhost/audio/secret-wish/transfer.ogg');
const params = (asset: string) => ({ params: Promise.resolve({ asset }) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('ART12_SECRET_WISH_ENABLED', 'true');
  deps.db.mockResolvedValue([{ audio_base_url: 'https://assets.example.test/event/audio/' }]);
  deps.viewer.mockResolvedValue({ role: 'player' });
});

afterEach(() => vi.unstubAllEnvs());

describe('runtime ART-12 audio source', () => {
  it('redirects an allowed file through GET and HEAD without a shared cache', async () => {
    for (const handle of [GET, HEAD]) {
      const response = await handle(request, params('transfer.ogg'));
      expect(response.status).toBe(307);
      expect(response.headers.get('Location')).toBe('https://assets.example.test/event/audio/transfer.ogg');
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    }
  });

  it('rejects unknown assets, disabled events, and unconfigured or invalid origins', async () => {
    for (const asset of ['../transfer.ogg', 'transfer.mp3', 'arbitrary.ogg']) {
      expect((await GET(request, params(asset))).status).toBe(404);
    }
    expect(deps.db).not.toHaveBeenCalled();
    deps.db.mockResolvedValueOnce([]).mockResolvedValueOnce([{ audio_base_url: 'http://example.test/' }]);
    expect((await GET(request, params('transfer.ogg'))).status).toBe(404);
    expect((await GET(request, params('transfer.ogg'))).status).toBe(404);
    vi.stubEnv('ART12_SECRET_WISH_ENABLED', 'false');
    expect((await GET(request, params('transfer.ogg'))).status).toBe(404);
  });

  it('keeps the configured location private to signed-in game profiles', async () => {
    for (const viewer of [null, { role: 'spectator' }]) {
      deps.viewer.mockResolvedValueOnce(viewer);
      const response = await GET(request, params('transfer.ogg'));
      expect(response.status).toBe(404);
      expect(response.headers.has('Location')).toBe(false);
    }
  });
});
