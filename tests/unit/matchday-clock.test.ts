import { expect, it, vi } from 'vitest';
import { remainingLabel } from '@/lib/ui/matchday-clock';

it('matches the server render across clock skew and a second boundary', () => {
  const end = '2026-12-14T12:00:00Z';
  const initial = Date.parse(end) - 2100;
  const clock = vi.spyOn(Date, 'now');
  try {
    clock.mockReturnValue(initial);
    const server = remainingLabel(end, initial);
    clock.mockReturnValue(initial + 3600000);
    expect(remainingLabel(end, initial)).toBe(server);
    expect(server).toContain('00:00:02');
    expect(remainingLabel(end, initial + 1100)).toContain('00:00:01');
    expect(remainingLabel(end, initial + 2100)).toBe('игровой день закончился');
    expect(clock).not.toHaveBeenCalled();
  } finally { clock.mockRestore(); }
});
