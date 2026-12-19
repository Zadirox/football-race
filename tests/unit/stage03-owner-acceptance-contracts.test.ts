import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('FR-OWNER-006 map chapter navigation toggle contract', () => {
  const src = read('components/map/MapChapterNavigation.tsx');

  it('uses functional toggle for trigger button', () => {
    expect(src).toContain('setOpen((v) => !v)');
    expect(src).not.toContain('setOpen(!open)');
  });

  it('uses robust outside-click containment (portal/ref safe)', () => {
    expect(src).toContain("trigger.current?.closest('nav')");
    expect(src).toContain("trigger.current?.contains(target)");
  });

  it('suppresses touch compatibility click on outside dismiss to avoid map-cell retarget', () => {
    expect(src).toContain('const touch = event.pointerType === \'touch\';');
    expect(src).toContain('if (touch) suppressTouchClick(event.clientX, event.clientY);');
  });
});

describe('FR-OWNER-005 update journal sound default contract', () => {
  const src = read('components/game-updates/UpdatePresentation.tsx');

  it('attempts auto-start and retries on first permissible interaction', () => {
    expect(src).toContain('Owner-approved: sound on by default unless user explicitly muted earlier.');
    expect(src).toContain("window.addEventListener('pointerdown', unlock, { passive: true })");
    expect(src).toContain("window.addEventListener('keydown', unlock)");
    expect(src).toContain("window.addEventListener('touchstart', unlock, { passive: true })");
  });

  it('does not auto-start when muted and keeps explicit mute check', () => {
    expect(src).toContain('if (!allowUnmute) { setSoundBlocked(true); return false; }');
    expect(src).toContain('if (isMuted()) return;');
    expect(src).toContain('if (isMuted())');
  });
});
