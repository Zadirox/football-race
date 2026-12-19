const DAY_MS = 86_400_000;
// 09:00 по Москве = 06:00 UTC. Изолируем игровую дату от часового пояса браузера.
const RESET_UTC_MS = 6 * 3_600_000;
const LIMITS = [3, 4, 3, 4, 4, 5, 5] as const;

export type WinterPassDay = {
  startDate: string;
  gameDate: string;
  day: number;
  allowance: number | null;
  nextResetAt: string;
};

export type WinterPassView = WinterPassDay & { remaining: number | null };

export function parseWinterPassStart(input: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return undefined;
  const utc = Date.parse(`${input}T00:00:00.000Z`);
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== input) return undefined;
  return utc;
}

export function winterPassDay(startDate: string, now: Date): WinterPassDay | null {
  const start = parseWinterPassStart(startDate);
  const ts = now.getTime();
  if (start === undefined || !Number.isFinite(ts)) return null;
  const utcDay = Math.floor((ts - RESET_UTC_MS) / DAY_MS) * DAY_MS;
  const day = (utcDay - start) / DAY_MS + 1;
  if (day < 1 || day > 8) return null;
  return {
    startDate,
    day,
    gameDate: new Date(utcDay).toISOString().slice(0, 10),
    allowance: LIMITS[day - 1] ?? null,
    nextResetAt: new Date(utcDay + DAY_MS + RESET_UTC_MS).toISOString(),
  };
}
