import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/winter-trial-cooldown/route';
import { trialCooldownAction } from '@/lib/actions/winter-trials';

vi.mock('@/lib/actions/winter-trials', () => ({ trialCooldownAction: vi.fn() }));

describe('cooldown read-only transport', () => {
  const request = new Request('http://127.0.0.1/api/winter-trial-cooldown?trial=chimneySanta');

  beforeEach(() => vi.resetAllMocks());

  it('preserves the Codex response and never shares an authenticated response through a cache', async () => {
    const value = { ok: true, cooldown: { serverTime: 500, availableAt: 850 } } as const;
    vi.mocked(trialCooldownAction).mockResolvedValue(value);
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Vary')).toBe('Cookie');
    expect(await response.json()).toEqual(value);
    expect(trialCooldownAction).toHaveBeenCalledOnce();
    expect(trialCooldownAction).toHaveBeenCalledWith('chimneySanta');
  });

  it('publishes no cooldown data for a rejected session or trial', async () => {
    vi.mocked(trialCooldownAction).mockResolvedValue({ ok: false });
    const response = await GET(request);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false });
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
