import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { RewardAssetsQA } from '@/components/winter-promotions/RewardAssetsQA';
import type { RewardDivision, RewardKind } from '@/components/winter-promotions/reward-assets';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const KIND_SET = new Set<RewardKind>(['promotion', 'tactical', 'draft', 'briefcase', 'identity', 'racer']);
const DIVISION_SET = new Set<RewardDivision>(['professional', 'master', 'elite', 'legend']);

export default async function LocalWinterRewardAssetsQA({ searchParams }: { searchParams?: SearchParams }) {
  if (process.env.NODE_ENV === 'production' || !winterPresentationEnabled(process.env)) notFound();
  const params = (await searchParams) ?? {};
  const kindRaw = typeof params.kind === 'string' ? params.kind : undefined;
  const divisionRaw = typeof params.division === 'string' ? params.division : undefined;
  const initialKind = kindRaw && KIND_SET.has(kindRaw as RewardKind) ? (kindRaw as RewardKind) : undefined;
  const initialDivision = divisionRaw && DIVISION_SET.has(divisionRaw as RewardDivision) ? (divisionRaw as RewardDivision) : undefined;
  return <RewardAssetsQA initialKind={initialKind} initialDivision={initialDivision} />;
}
