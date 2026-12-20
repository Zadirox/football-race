import type { PerformancePosition } from './types';

export type MappingImportRow = {
  internal_player_key: string;
  internal_kind: 'club' | 'national';
  canonical_player_key: string;
  card_player_name: string;
  card_team_key: string;
  card_team_name: string;
  role_group: PerformancePosition | null;
  provider: 'sstats_ls';
  provider_player_id: string;
  provider_player_name: string | null;
  provider_team_id: string | null;
  provider_team_name: string | null;
  provider_birth_date: string | null;
  match_method: string;
  match_confidence: number;
  status: 'auto_confirmed' | 'confirmed' | 'candidate' | 'ambiguous' | 'unmatched' | 'rejected';
  evidence: Record<string, unknown>;
  source_snapshot: string;
};

export type ManualReviewDecision = {
  internal_player_key: string;
  provider?: 'sstats_ls';
  provider_player_id?: string | null;
  decision: 'confirm' | 'reject' | 'skip';
  note?: string;
  reviewer?: string;
};

function asKind(v: unknown): 'club' | 'national' {
  return v === 'national' ? 'national' : 'club';
}

function asPos(v: unknown): PerformancePosition | null {
  return v === 'GK' || v === 'DEF' || v === 'MID' || v === 'FWD' ? v : null;
}

/** Imports only confirmed/auto_confirmed mappings from enriched mapping results. */
export function importConfirmedMappings(mappingResults: any[], sourceSnapshot = 'mapping_results_enriched.json'): MappingImportRow[] {
  const out: MappingImportRow[] = [];
  for (const r of mappingResults) {
    const status = String(r?.finalStatus ?? r?.status ?? '');
    if (status !== 'auto_confirmed' && status !== 'confirmed') continue;
    const ls = r?.ls?.selected;
    if (!ls?.id) continue;
    const internalKey = String(r?.internalKey ?? '');
    if (!internalKey) continue;
    out.push({
      internal_player_key: internalKey,
      internal_kind: asKind(r?.kind),
      canonical_player_key: String(r?.canonicalPlayerKey ?? internalKey),
      card_player_name: String(r?.playerName ?? ''),
      card_team_key: String(r?.teamKey ?? ''),
      card_team_name: String(r?.teamName ?? ''),
      role_group: asPos(r?.roleGroup),
      provider: 'sstats_ls',
      provider_player_id: String(ls.id),
      provider_player_name: ls.name ? String(ls.name) : null,
      provider_team_id: ls.teamId != null ? String(ls.teamId) : null,
      provider_team_name: ls.teamName ? String(ls.teamName) : null,
      provider_birth_date: ls.birthDate ? String(ls.birthDate).slice(0, 10) : null,
      match_method: String(r?.ls?.method ?? r?.method ?? 'import_confirmed'),
      match_confidence: Number(r?.ls?.confidence ?? r?.confidence ?? 100),
      status: status as 'auto_confirmed' | 'confirmed',
      evidence: { sa: r?.sa ?? null, ls: r?.ls ?? null, bridge: r?.bridge ?? null },
      source_snapshot: sourceSnapshot,
    });
  }
  return out;
}

/** Converts manual review decisions (from HTML tool export) into mapping updates. */
export function importManualReviewDecisions(decisions: ManualReviewDecision[], packByKey: Map<string, any>): MappingImportRow[] {
  const out: MappingImportRow[] = [];
  for (const d of decisions) {
    if (d.decision !== 'confirm') continue;
    if (!d.provider_player_id) continue;
    const base = packByKey.get(d.internal_player_key);
    if (!base) continue;
    out.push({
      internal_player_key: d.internal_player_key,
      internal_kind: asKind(base?.kind),
      canonical_player_key: String(base?.canonicalPlayerKey ?? d.internal_player_key),
      card_player_name: String(base?.playerName ?? ''),
      card_team_key: String(base?.teamKey ?? ''),
      card_team_name: String(base?.teamName ?? ''),
      role_group: asPos(base?.roleGroup),
      provider: 'sstats_ls',
      provider_player_id: String(d.provider_player_id),
      provider_player_name: null,
      provider_team_id: null,
      provider_team_name: null,
      provider_birth_date: null,
      match_method: 'manual_html_review',
      match_confidence: 100,
      status: 'confirmed',
      evidence: { manualDecision: d, reviewPack: base },
      source_snapshot: 'manual_review_pack_v2.json',
    });
  }
  return out;
}
