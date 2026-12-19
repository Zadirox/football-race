import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { masterRewardCue, REWARD_KINDS, rewardModelPath } from '@/components/winter-promotions/reward-assets';

function publicAsset(url: string) { return readFileSync('public' + url); }
function digest(buffer: Buffer) { return createHash('sha256').update(buffer).digest('hex'); }

const models = [
  ['promotion', 'professional', 'shield', '/assets/packs/3d/professional.glb', 'a84552ee761ceabda4637fb7496220c4cd9c76b9919a6fe69894a9d4e699edfc'],
  ['promotion', 'master', 'shield', '/assets/packs/3d/master.glb', '92f8dd5d5be8a04a6a0101d37aecf4961eb68a54d6fa266d1a82d6a5276b2c32'],
  ['promotion', 'elite', 'shield', '/assets/packs/3d/elite.glb', '07b0c5a9c2edeec417a35ced168cb17469f2ec34d4f3cc8aa463acc532295073'],
  ['promotion', 'legend', 'shield', '/assets/packs/3d/legend.glb', '947e9fb25a180e1631b077e3fb2446d9878cddb2c1584472d34a37ca605bb259'],
  ['briefcase', 'professional', 'shield', '/assets/cases/3d/professional-case.glb', 'e16b0287f9fc491c0627ec9c00839c1412a3f28f5c1acd4b887ed12a164790e8'],
  ['briefcase', 'master', 'shield', '/assets/cases/3d/master-case.glb', '41f82ebc934acf27a6e77767f42948f83d3e4c91f1c624865245c0d5ce9c1f13'],
  ['briefcase', 'elite', 'shield', '/assets/cases/3d/elite-case.glb', 'e8a91d3b062770fd4dea2c1035c95d154c9601fe156ebc3960dbaa00b30d49d0'],
  ['briefcase', 'legend', 'shield', '/assets/cases/3d/legend-case.glb', 'eaf6993ffe0f0a9f24bf945676a780887ed501a5e4e05427bb5b14e363e6f691'],
  ['tactical', 'professional', 'shield', '/assets/items/3d/shield.glb', 'b2f1ab89ed7fce20e4f04bb2dcd3afb4fa819d3fec390ed2a6535c897c668deb'],
  ['tactical', 'professional', 'second-chance', '/assets/items/3d/second-chance.glb', '82a823ab4d3b7f609797a3c5939879959c789cc88d89f0b89d3e683ccbbf82a1'],
  ['tactical', 'professional', 'cleanse', '/assets/items/3d/cleanse.glb', '020feb3b6a90822f10d53e7c030914fdf28eccc4b98fcf7ebc4b679de1e5f875'],
  ['tactical', 'professional', 'trip', '/assets/items/3d/trip.glb', 'e22d0a98c3ddc5251b003ec1d68901623d672bb8a36eaaf75b7e6b66bc9c4d38'],
] as const;

test.each(models)('uses the exact registered %s model (%s, %s)', (kind, division, item, path, sha) => {
  expect(rewardModelPath(kind, division, item)).toBe(path);
  const bytes = publicAsset(path);
  expect(digest(bytes)).toBe(sha);
  expect(bytes.subarray(0, 4).toString()).toBe('glTF');
  const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as {
    animations?: { name: string }[];
  };
  expect(json.animations?.map((clip) => clip.name) ?? []).toEqual(
    kind === 'briefcase' ? ['unlock', 'open', 'close'] : [],
  );
});

const cues = [
  ['promotion', '40a95979389f7a33c655f96cfaa1e9a8a5edb9caab821968ea0ec86a8e2921ac'],
  ['tactical', '7fe1f7d91a374b577ac75ebb35060c7c7677cb0a23acbc20ac2a00b358ad14df'],
  ['draft', 'd96024931d378f4e66ec1bdaa1c5e1c900700ec835c0d150c8cc8baf027c0871'],
  ['briefcase', 'f7d13ba7e1101433e1a3fc4be86c35c719d80d011d39accffdf7bb5eff96179d'],
  ['identity', 'a7e940f4146693ddc7c039c82f9391cd3d858830bd778104947d2a1dc7a06e19'],
  ['racer', '8701ad90d880d4dd43f3ee69cb2e94a5b66d2edfa66e7234022b3269481d01d7'],
] as const;

test.each(cues)('uses the exact original Master %s audio', (kind, sha) => {
  expect(REWARD_KINDS).toContain(kind);
  expect(digest(publicAsset(masterRewardCue(kind)))).toBe(sha);
});

test('missing dedicated asset types never substitute ordinary packs or local fake models', () => {
  for (const kind of ['draft', 'identity', 'racer'] as const) {
    expect(rewardModelPath(kind, 'professional', 'shield')).toBeNull();
  }
});
