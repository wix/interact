// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { components, getComponent, matchReport } from '@wix/interact-scenes';

describe('shared scene library', () => {
  it('resolves the same eight scenes the playground uses', () => {
    expect(components.map((c) => c.id)).toEqual([
      'card',
      'card-list',
      'card-grid',
      'hero-section',
      'figure',
      'header',
      'nav-menu',
      'carousel',
    ]);
  });

  it('resolves scene assets from the shared package', () => {
    expect(getComponent('card')!.html).toMatch(/<img [^>]*src="[^"]*\/scene-library\/[^"]+\.jpg"/);
  });

  it('matches the card lesson target against the scene markup', () => {
    expect(getComponent('card')!.keys.map((k) => k.key)).toContain('card-image');
    expect(matchReport('card', { key: 'card-image' })).toEqual({ kind: 'matches', count: 1 });
  });
});
