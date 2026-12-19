/** Usage: node components/winter-cosmetics/verify-models.mjs */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const directory = new URL('../../public/art/cosmetics/v6/', import.meta.url);
const { files, previewAudio } = JSON.parse(await readFile(new URL('./asset-integrity.json', import.meta.url), 'utf8'));
const modelFiles = Object.keys(files).filter((file) => file.endsWith('.glb'));
assert.equal(modelFiles.length, 12);
assert.equal(Object.keys(files).length - modelFiles.length, 46);
for (const [file, hash] of Object.entries(files)) {
  const bytes = await readFile(new URL(file, directory));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, file);
  if (!file.endsWith('.glb')) continue;
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF', file);
  assert.equal(bytes.readUInt32LE(4), 2, file);
  assert.equal(bytes.readUInt32LE(8), bytes.length, file);
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON', file);
  const model = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  assert.ok(model.extensionsRequired.includes('EXT_meshopt_compression'), file);
  for (const { uri } of model.images) {
    assert.match(uri, /^\.\.\/shared\/[a-f0-9]{64}\.(?:jpg|png|webp)$/);
    assert.ok(Object.hasOwn(files, uri.slice(3)), `${file}: ${uri}`);
  }
}
assert.equal(Object.keys(previewAudio).length, 6);
for (const [file, hash] of Object.entries(previewAudio)) {
  const bytes = await readFile(new URL(file, directory));
  assert.equal(bytes.toString('ascii', 0, 4), 'OggS', file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, file);
}
const { textures } = JSON.parse(await readFile(new URL('./vfx-source-integrity.json', import.meta.url), 'utf8'));
assert.equal(Object.keys(textures).length, 2);
for (const [file, hash] of Object.entries(textures)) {
  const bytes = await readFile(new URL(`effects/${file}`, directory));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, file);
}
console.log('PASS: 12 immutable Master models, 46 textures, Meshopt, complete relative asset references, six original dice preview OGGs and two Elite trail optical textures.');
const gameModels = JSON.parse(await readFile(new URL('./game-model-integrity.json', import.meta.url), 'utf8'));
assert.equal(Object.keys(gameModels).length, 14);
for (const [file, info] of Object.entries(gameModels)) {
  const bytes = await readFile(new URL(`../../${file}`, import.meta.url));
  assert.equal(bytes.length, info.bytes, file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), info.sha256, file);
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF', file);
  const model = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  assert.deepEqual((model.animations ?? []).map(({ name }) => name), info.clips, file);
}
console.log('PASS: 14 approved game GLBs, bytes and native clip names.');
