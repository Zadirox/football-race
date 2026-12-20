export type ValidationIssue = { path: string; message: string; severity: 'error' | 'warning' };

export type ValidationResult = { ok: boolean; issues: ValidationIssue[] };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function validateLineupPayload(payload: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isObj(payload)) {
    return { ok: false, issues: [{ path: '$', message: 'payload must be an object', severity: 'error' }] };
  }
  const data = payload.data;
  const players = Array.isArray(data) ? data : (isObj(data) ? (data.players ?? data.lineup ?? data.items) : null);
  if (!Array.isArray(players)) {
    issues.push({ path: '$.data', message: 'expected array of players (or data.players/items)', severity: 'error' });
    return { ok: false, issues };
  }
  players.forEach((p, i) => {
    const path = `$.data[${i}]`;
    if (!isObj(p)) { issues.push({ path, message: 'player must be object', severity: 'error' }); return; }
    if (p.playerId == null && p.id == null) issues.push({ path: `${path}.playerId`, message: 'missing playerId/id', severity: 'error' });
    if (typeof p.playerName !== 'string' || !p.playerName.trim()) issues.push({ path: `${path}.playerName`, message: 'missing playerName', severity: 'warning' });
    if (!isObj(p.statistics)) issues.push({ path: `${path}.statistics`, message: 'missing statistics object', severity: 'warning' });
    if (p.position != null && typeof p.position !== 'string') issues.push({ path: `${path}.position`, message: 'position must be string', severity: 'warning' });
  });
  return { ok: !issues.some(i => i.severity === 'error'), issues };
}

export function validateGameMetaPayload(payload: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isObj(payload)) return { ok: false, issues: [{ path: '$', message: 'payload must be object', severity: 'error' }] };
  const data = isObj(payload.data) ? payload.data : payload;
  for (const key of ['id', 'status', 'date', 'homeTeam', 'awayTeam']) {
    if ((data as any)[key] == null) issues.push({ path: `$.${key}`, message: `missing ${key}`, severity: 'warning' });
  }
  return { ok: !issues.some(i => i.severity === 'error'), issues };
}
