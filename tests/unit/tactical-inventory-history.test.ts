import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, test } from 'vitest';

function parse(path: string) {
  return ts.createSourceFile(path, readFileSync(resolve(process.cwd(), path), 'utf8'),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function findJsx(source: ts.SourceFile, tag: string) {
  let found: ts.JsxSelfClosingElement | ts.JsxElement | undefined;
  function visit(node: ts.Node) {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === tag) found = node;
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === tag) found = node;
    if (!found) ts.forEachChild(node, visit);
  }
  visit(source);
  if (!found) throw new Error(`Missing ${tag} in ${source.fileName}`);
  return found;
}

function ancestors(node: ts.Node) {
  const result: ts.Node[] = [];
  for (let parent = node.parent; parent; parent = parent.parent) result.push(parent);
  return result;
}

describe('ordinary tactical tray read-only history', () => {
  test('mounts the authenticated owner’s panel even without a selected item/model', () => {
    const source = parse('components/map/TacticalInventory.tsx');
    const panel = findJsx(source, 'TacticalRealPanel');
    expect(panel.getText(source)).toContain('selected={selected ?? null}');
    const parents = ancestors(panel);
    expect(parents.filter(ts.isConditionalExpression).map((branch) => branch.condition.getText(source)))
      .not.toContain('selected');
    expect(parents.filter(ts.isBinaryExpression)
      .some((condition) => condition.left.getText(source) === 'real && player?.isMe'))
      .toBe(true);
  });

  test('reconciles an unexpired second chance outside the shared board snapshot cache', () => {
    const source = readFileSync(resolve(process.cwd(), 'lib/repo/season.ts'), 'utf8');
    const freshProjection = source.slice(source.indexOf('export const loadSeasonSnapshot'), source.indexOf('async function loadCachedBoardSnapshot'));
    expect(freshProjection).toContain("kind = 'second_chance' and resolved_at is null and expires_at > now()");
    expect(freshProjection).toContain('profile_id = \${viewer.profileId}');
    expect(freshProjection).toContain("if (activeSecondChance || pending?.kind === 'second_chance') pending = activeSecondChance");
  });

  test('renders persisted notices and reroll history outside item-specific controls', () => {
    const source = parse('components/map/TacticalRealPanel.tsx');
    const history = findJsx(source, 'details');
    expect(ancestors(history).filter(ts.isBinaryExpression).map((condition) => condition.left.getText(source)))
      .not.toContain('selected');
    expect(history.getText(source)).toContain('props.tacticalState.history');
    expect(history.getText(source)).toContain('props.tacticalState.notifications');
    expect(history.getText(source)).toContain("second_chance_reroll:'переброс'");
  });
});
