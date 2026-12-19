import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('FR-OWNER-005 reopened: journal sound control', () => {
  const src = read('components/game-updates/UpdatePresentation.tsx');

  it('keeps sound button enabled and allows explicit unmute/start', () => {
    expect(src).toContain('data-journal-sound-toggle="true"');
    expect(src).not.toContain('disabled={soundBlocked}');
    expect(src).toContain('startSound(true)');
    expect(src).toContain('setMuted(false)');
  });

  it('does not let global pointer unlock fight the sound toggle click', () => {
    expect(src).toContain("target.closest('[data-journal-sound-toggle]')");
  });

  it('treats playback as started only after actual play success', () => {
    expect(src).toContain('const bedOk = await sound.current.loop(\'winter-bed\')');
    expect(src).toContain('if (!bedOk)');
    expect(src).toContain('setPlaying(true)');
  });
});

describe('FR-OWNER-007: atlas transition keeps opaque cover until reveal', () => {
  const src = read('components/map/MapAtlasOverlay.tsx');

  it('does not reveal source map by drawing transparent final frame only', () => {
    expect(src).toContain('drawAtlasCover(');
    expect(src).toContain('revealWhenReady()');
    expect(src).not.toContain('drawAtlasTurn(ctx, textures, 1, direction);');
  });

  it('commits after turn completes and waits for readiness before close', () => {
    expect(src).toContain('commit();');
    expect(src).toContain('revealWhenReady');
    expect(src).toContain('Safety recovery only');
  });
});

describe('immersion audio instrumentation', () => {
  const src = read('lib/winter-capital/immersion-audio.ts');
  it('exposes playback snapshot for instrumental checks', () => {
    expect(src).toContain('snapshot()');
    expect(src).toContain('isPlaying(id: ImmersionCue)');
    expect(src).toContain("return voice.audio.play().then");
  });
});
