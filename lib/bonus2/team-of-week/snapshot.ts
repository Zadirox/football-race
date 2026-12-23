import { createHash } from 'node:crypto';
import type { TeamOfWeekPayload, TeamOfWeekWeek } from './types';

export type TeamOfWeekSnapshot = {
  snapshotVersion: 'totw-snapshot-v1';
  criteriaVersion: string;
  criteriaStatus: TeamOfWeekPayload['criteriaStatus'];
  source: TeamOfWeekPayload['source'];
  sourceLabel: string;
  generatedAt: string;
  week: TeamOfWeekWeek;
  /** Stable hash for publish/idempotency decisions. */
  snapshotHash: string;
  /** Publish is blocked unless coverage is confirmed complete and week is final by rules. */
  publishAllowed: boolean;
  publishBlockers: string[];
};

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return Object.keys(obj).sort().reduce<Record<string, unknown>>((acc, k) => {
      acc[k] = stable(obj[k]);
      return acc;
    }, {});
  }
  return value;
}

export function buildTeamOfWeekSnapshot(payload: TeamOfWeekPayload, week: TeamOfWeekWeek): TeamOfWeekSnapshot {
  const publishBlockers: string[] = [];
  if (payload.criteriaStatus !== 'approved') publishBlockers.push('criteria_not_approved');
  if (week.coverageStatus !== 'confirmed_complete') publishBlockers.push('coverage_not_confirmed_complete');
  if (week.status !== 'final') publishBlockers.push('week_not_final');
  if (week.slots.some((s) => !s.player)) publishBlockers.push('incomplete_slots');
  const ids = week.slots.map(s => s.player?.canonicalPlayerId?.trim());
  if (week.formation !== '4-3-3' || week.slots.length !== 11 || new Set(week.slots.map(s => s.slot)).size !== 11 ||
      week.slots.some(s => s.player?.position !== s.position ||
        s.position !== (s.slot === 'GK' ? 'GK' : ['LB','CB1','CB2','RB'].includes(s.slot) ? 'DEF' :
          ['LM','CM','RM'].includes(s.slot) ? 'MID' : 'FWD'))) publishBlockers.push('invalid_formation');
  if (ids.some(id => !id) || new Set(ids).size !== 11) publishBlockers.push('invalid_identity');
  const publishAllowed = publishBlockers.length === 0;

  const hashPayload = {
    snapshotVersion: 'totw-snapshot-v1',
    criteriaVersion: payload.criteriaVersion,
    source: payload.source,
    weekKey: week.weekKey,
    formation: week.formation,
    periodStartMsk: week.periodStartMsk,
    periodEndMsk: week.periodEndMsk,
    coverageStatus: week.coverageStatus,
    slots: week.slots.map((s) => ({
      slot: s.slot,
      position: s.position,
      playerKey: s.player?.playerKey ?? null,
      canonicalPlayerId: s.player?.canonicalPlayerId ?? null,
      score: s.player?.score ?? null,
      confirmedMatches: s.player?.confirmedMatches ?? null,
      totalMinutes: s.player?.totalMinutes ?? null,
    })),
  };

  const snapshotHash = createHash('sha256').update(JSON.stringify(stable(hashPayload))).digest('hex');

  return {
    snapshotVersion: 'totw-snapshot-v1',
    criteriaVersion: payload.criteriaVersion,
    criteriaStatus: payload.criteriaStatus,
    source: payload.source,
    sourceLabel: payload.sourceLabel,
    generatedAt: payload.generatedAt,
    week,
    snapshotHash,
    publishAllowed,
    publishBlockers,
  };
}

export function buildTeamOfWeekSnapshots(payload: TeamOfWeekPayload): TeamOfWeekSnapshot[] {
  return payload.weeks.map((week) => buildTeamOfWeekSnapshot(payload, week));
}
