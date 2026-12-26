import { describe, expect, it } from 'vitest';
import { getComponent } from '@wix/interact-scenes';
import { decodePayload, encodePayload, MAX_LINK_LENGTH, playgroundHandoff } from './handoff';
import { plainConfig } from './draft';
import { decodeConfigPayload, parseRoute } from '../../../playground/src/router';

describe('playground handoff', () => {
  const config = structuredClone(getComponent('hero-section')!.starter!);

  it('round-trips any text through the link payload', () => {
    for (const text of ['{}', 'é → ✓ 🎉', JSON.stringify(config)]) {
      const payload = encodePayload(text);
      expect(payload).toMatch(/^[\w-]*$/);
      expect(decodePayload(payload)).toBe(text);
    }
  });

  it('opens the same scene in the playground editor with the plain config', () => {
    const handoff = playgroundHandoff('hero-section', config);
    expect(handoff.inLink).toBe(true);
    expect(handoff.href.startsWith('../playground/#/edit/hero-section?config=')).toBe(true);
    // The playground reads back exactly the config the preview runs.
    const route = parseRoute(handoff.href.slice('../playground/'.length));
    expect(route).toMatchObject({ view: 'editor', id: 'hero-section', mode: 'edit' });
    expect(JSON.parse((route as { config: string }).config)).toEqual(plainConfig(config));
    expect(decodeConfigPayload(encodePayload('✓'))).toBe('✓');
  });

  it('falls back to the scene alone when the config is too long for a link', () => {
    const long = structuredClone(config);
    long.interactions[0].effects = Array.from({ length: 200 }, (_, i) => ({
      key: 'hero',
      effectId: 'word-rise',
      selector: `.part-${i}`,
    }));
    const handoff = playgroundHandoff('hero-section', long);
    expect(handoff.inLink).toBe(false);
    expect(handoff.href).toBe('../playground/#/edit/hero-section');
    expect(handoff.json.length).toBeGreaterThan(MAX_LINK_LENGTH);
    expect(JSON.parse(handoff.json)).toEqual(plainConfig(long));
  });
});
