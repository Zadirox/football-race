import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('FR-OWNER-007 stage03.4 atlas composition', () => {
  it('uses ~1600ms turn duration', () => {
    const motion = read('components/map/atlas-motion.ts');
    expect(motion).toContain('export const ATLAS_TURN_MS = 1600;');
  });

  it('draws destination as base layer and source only as turning page', () => {
    const paper = read('components/map/atlas-paper.ts');
    const overlay = read('components/map/MapAtlasOverlay.tsx');
    expect(paper).toContain('drawAtlasCover(ctx, destination.front)');
    expect(paper).toContain('drawAtlasTurn(');
    expect(paper).toContain('destination: AtlasTextures');
    expect(paper).toContain('source: AtlasTextures');
    expect(paper).toContain('drawImage(source.front');
    expect(paper).toContain('back ? source.back : source.front');
    expect(overlay).toContain("drawAtlasTurn(ctx, turn.destination, turn.source, 0, direction)");
    expect(overlay).toContain("drawAtlasTurn(ctx, turn.destination, turn.source, progress, direction)");
    expect(overlay).toContain('drawAtlasCover(ctx, turn.destination.front)');
    expect(overlay).not.toContain('drawAtlasTurn(ctx, textures, 0.72, direction);');
  });
});

describe('FR-OWNER-005 stage03.4 journal audio balance', () => {
  it('reduces journal atmosphere by 20% and journal foley by 10%', () => {
    const src = read('lib/winter-capital/immersion-audio.ts');
    // journal atmosphere/music bed
    expect(src).toContain("'winter-bed': ['ambience', .608]");
    // journal foley -10%
    expect(src).toContain("'journal-open': ['sfx', .558]");
    expect(src).toContain("'page-turn-1': ['sfx', .612]");
    expect(src).toContain("'page-turn-2': ['sfx', .576]");
    expect(src).toContain("'document': ['sfx', .558]");
    expect(src).toContain("'envelope': ['sfx', .612]");
    expect(src).toContain("'seal-break': ['sfx', .648]");
    expect(src).toContain("'seal-press': ['sfx', .513]");
    expect(src).toContain("'stamp': ['sfx', .54]");
    expect(src).toContain("'wood': ['sfx', .486]");
    // non-journal unchanged
    expect(src).toContain("'atlas-leaf': ['sfx', .66]");
    expect(src).toContain("'city-night': ['ambience', .66]");
    expect(src).toContain("'scout-office': ['ambience', .78]");
    expect(src).toContain("'chapter-bell': ['cinematics', .72]");
    expect(src).toContain("'arrival-bells': ['cinematics', .56]");
  });
});
