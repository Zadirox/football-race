import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import evidence from '../../docs/winter-capital/png-approval-evidence.json';
import { winterBriefcaseArt, winterDivisionArt, winterPromotionPackArt, winterTacticalArt } from '@/lib/game/winter-approved-art';

const promoted = ['professional', 'master', 'elite', 'legend'] as const;
const paths = [
  ...['amateur' as const, ...promoted].map(winterDivisionArt),
  ...promoted.map(winterPromotionPackArt),
  ...(['shield', 'second-chance', 'cleanse', 'trip'] as const).map(winterTacticalArt),
  ...promoted.map(winterBriefcaseArt),
];

test('the 17 visual lookups use exactly the approved original Variant A, in review order', () => {
  expect(paths.map((path) => 'public' + path)).toEqual(evidence.map(({ key }) => key));
  expect(new Set(paths).size).toBe(17);
  for (const row of evidence) {
    const bytes = readFileSync(row.key);
    const sha = createHash('sha256').update(bytes).digest('hex');
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(row.approved_letter).toBe('A');
    expect(row.runtime_sha256).toBe(sha);
    expect(row.variants.find((candidate) => candidate.letter === 'A')?.sha256).toBe(sha);
    if (row.linked_model) expect(readFileSync(row.linked_model).subarray(0, 4).toString()).toBe('glTF');
  }
});
