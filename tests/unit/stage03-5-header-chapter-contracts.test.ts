import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('Stage 03.5 header/chapter contracts', () => {
  it('waits for the independently streamed Header to commit before attaching the portal', () => {
    const header = read('components/shell/Header.tsx');
    const nav = read('components/map/MapChapterNavigation.tsx');
    expect(header).toContain('ref={markMapChapterSlot}');
    expect(header).toContain("node?.setAttribute('data-map-chapter-ready', '')");
    expect(nav).toContain('#${MAP_CHAPTER_SLOT}[data-map-chapter-ready]');
    expect(nav).toContain('MutationObserver');
    expect(nav).toContain("attributeFilter: ['data-map-chapter-ready']");
    expect(nav).toContain('observer.observe(document.body');
  });

  it('keeps chapter switcher gated by server-visible winter board only', () => {
    const hud = read('components/map/GameHud.tsx');
    expect(hud).toContain('const winterVisible = Boolean(snapshot.winterBoard);');
    expect(hud).toContain('{winterVisible && (');
    expect(hud).toContain('<MapChapterNavigation');
    expect(hud).toContain('shownChapter = winterVisible ? reviewChapter ?? ownChapter : 1');
    expect(hud).not.toContain('winterVisible = true');
  });

  it('keeps the identity centered in one row and all tabs accessible without a second header floor', () => {
    const css = read('components/shell/season-header.module.css');
    const header = read('components/shell/Header.tsx');
    expect(css).toContain('grid-template-columns:minmax(0,1fr) max-content minmax(0,1fr)');
    expect(css).toContain('height:60px');
    expect(css).toContain('tab:not([data-essential])');
    expect(header).toContain('aria-label="Дополнительные игровые разделы"');
    expect(header).toContain('allowedTabs.map((item) => item.href).filter((id) => !visibleIds.has(id))');
    expect(header).toMatch(/const hasMenu\s*=\s*drawerTabs\.length\s*>\s*0\s*\|\|\s*hasTools/);
    expect(header).toContain('hidden={!hasMenu}');
    expect(header).toMatch(/\{me\s*&&\s*<div[^>]*><GameUpdateEntry /);
    expect(header).toContain("document.fonts?.addEventListener('loadingdone', onMeasure)");
    expect(header).toContain('id="map-promotion-slot"');
  });

  it('uses one guest entry and keeps unauthenticated roll feedback separate from execution', () => {
    const header = read('components/shell/Header.tsx');
    const hud = read('components/map/GameHud.tsx');
    expect(header).toContain('href="/login"');
    expect(hud).not.toContain('Ты гость: войди, чтобы играть');
    expect(hud).not.toContain('className="role-banner__link"');
    expect(hud).toMatch(/if \(isGuest\) \{\s+setToast[\s\S]+?return;[\s\S]+?if \(!canPlay/);
  });
});
