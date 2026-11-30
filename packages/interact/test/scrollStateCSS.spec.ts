import { describe, expect, it } from 'vitest';
import { generate, _generate } from '../src/core/css';
import { CSSRuleToString } from '../src/core/cssUtils';
import type { CSSRuleData, Interaction, InteractConfig } from '../src/types';

const SUPPORTS = '(animation-timeline: scroll()) and (animation-range: 0% 100%)';

const frost = {
  effectId: 'frost',
  key: 'header-bg',
  transition: { duration: 300, styleProperties: [{ name: 'backdrop-filter', value: 'blur(8px)' }] },
};

const scrollState = (params: Record<string, unknown>, effects: any[] = [frost]): Interaction =>
  ({ key: 'header', trigger: 'scrollState', params, effects }) as Interaction;

// the reduced-motion variants don't matter here
const generateOf = (...interactions: Interaction[]) =>
  _generate({ interactions } as InteractConfig, { forceReducedMotion: true });

const containerRules = (cssRules: CSSRuleData[]) => cssRules.filter((rule) => rule.container);
const hostRules = (cssRules: CSSRuleData[]) =>
  cssRules.filter((rule) => rule.declarations.some(({ name }) => /^--anm-\d/.test(name)));

describe('generate() for the scrollState trigger', () => {
  describe('Form 1', () => {
    it('sets the threshold property on :root past the offset, from a root scroll animation', () => {
      const { cssRules, keyframes, atProperty, listsRule } = generateOf(
        scrollState({ offset: 80 }),
      );

      expect(atProperty).toContain(
        '@property --intrct-scrl-root-y-80px { syntax: "<integer>"; inherits: true; initial-value: 0; }',
      );
      expect(keyframes.get('intrct-scrl-root-y-80px')).toEqual([
        { '--intrct-scrl-root-y-80px': 1, offset: 0 },
        { '--intrct-scrl-root-y-80px': 1, offset: 1 },
      ]);
      expect(hostRules(cssRules)).toEqual([
        {
          key: '',
          selector: ':root',
          childSelector: undefined,
          supports: SUPPORTS,
          declarations: [
            { name: '--anm-0', value: 'intrct-scrl-root-y-80px auto linear' },
            { name: '--anm-tmln-0', value: 'scroll(root block)' },
            {
              name: '--anm-rng-0',
              value: 'calc(80px + 0.1px) max(calc(80px + 1px), calc(100% + 1px))',
            },
          ],
        },
      ]);
      expect(listsRule).toMatch(/^:root, /);
    });

    it("applies the states under a style query of the property, keeping the runtime's state rule", () => {
      const { cssRules } = generateOf(scrollState({ offset: 80 }));

      expect(cssRules.find((rule) => rule.states?.includes('frost'))).toBeDefined();
      expect(containerRules(cssRules)).toEqual([
        expect.objectContaining({
          key: 'header-bg',
          childSelector: '> :first-child',
          container: 'style(--intrct-scrl-root-y-80px: 1)',
          supports: SUPPORTS,
          declarations: [{ name: 'backdrop-filter', value: 'blur(8px)' }],
        }),
      ]);
    });

    it('nests the conditions as @media > @supports > @container', () => {
      const css = generate({
        conditions: { desktop: { type: 'media', predicate: 'min-width: 1024px' } },
        interactions: [{ ...scrollState({ offset: 80 }), conditions: ['desktop'] }],
      } as InteractConfig);

      expect(css).toContain(
        [
          '@media (min-width: 1024px) and (prefers-reduced-motion: no-preference) {',
          `@supports ${SUPPORTS} {`,
          '@container style(--intrct-scrl-root-y-80px: 1) {',
          '[data-interact-key="header-bg"] > :first-child {',
          '  backdrop-filter: blur(8px);',
          '}',
        ].join('\n'),
      );
    });

    it('shares one property and animation per threshold', () => {
      const { cssRules, atProperty } = generateOf(
        scrollState({ offset: 80 }),
        scrollState({ offset: 80 }, [{ ...frost, effectId: 'other', key: 'other' }]),
        scrollState({ offset: 120 }),
      );

      expect(atProperty.filter((rule) => rule.includes('--intrct-scrl-'))).toHaveLength(2);
      expect(hostRules(cssRules).map(({ declarations }) => declarations[0])).toEqual([
        { name: '--anm-0', value: 'intrct-scrl-root-y-80px auto linear' },
        { name: '--anm-1', value: 'intrct-scrl-root-y-120px auto linear' },
      ]);
      expect(containerRules(cssRules).map(({ container }) => container)).toEqual([
        'style(--intrct-scrl-root-y-80px: 1)',
        'style(--intrct-scrl-root-y-80px: 1)',
        'style(--intrct-scrl-root-y-120px: 1)',
      ]);
    });

    it('names thresholds of any CSS unit, and maps the x axis to the inline timeline', () => {
      const { cssRules } = generateOf(
        scrollState({ offset: { value: 12.5, unit: 'percentage' }, axis: 'x' }),
      );

      expect(hostRules(cssRules)[0].declarations).toEqual([
        { name: '--anm-0', value: 'intrct-scrl-root-x-12_5pct auto linear' },
        { name: '--anm-tmln-0', value: 'scroll(root inline)' },
        {
          name: '--anm-rng-0',
          value: 'calc(12.5% + 0.1px) max(calc(12.5% + 1px), calc(100% + 1px))',
        },
      ]);
    });

    it.each(['self', 'nearest'])('hosts a %s scroller on the source element', (scroller) => {
      const { cssRules } = generateOf(
        scrollState({ offset: 10, scroller }, [{ ...frost, key: undefined, selector: '.item' }]),
      );

      expect(hostRules(cssRules)).toEqual([
        expect.objectContaining({
          key: 'header',
          selector: undefined,
          childSelector: '> :first-child',
          declarations: expect.arrayContaining([
            { name: '--anm-tmln-0', value: `scroll(${scroller} block)` },
          ]),
        }),
      ]);
      expect(containerRules(cssRules)[0]).toMatchObject({
        key: 'header',
        childSelector: '.item',
        container: `style(--intrct-scrl-${scroller}-y-10px: 1)`,
      });
    });

    it("gives the host's animation an entry of its own among its effects'", () => {
      const { cssRules } = generateOf(
        scrollState({ scroller: 'self' }, [
          { ...frost, key: undefined, selector: '.item' },
          {
            effectId: 'fade',
            key: 'header',
            duration: 300,
            keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }] },
          },
        ]),
      );

      const animations = cssRules
        .filter((rule) => rule.key === 'header' && rule.childSelector === '> :first-child')
        .flatMap(({ declarations }) => declarations.filter(({ name }) => /^--anm-\d/.test(name)));
      expect(animations.map(({ name }) => name)).toEqual(['--anm-0', '--anm-1']);
    });
  });

  describe('Form 2', () => {
    it("also queries the root's last scroll direction on a scroll-state container", () => {
      const { cssRules } = generateOf(scrollState({ offset: 80, direction: 'end' }));

      expect(cssRules).toContainEqual({
        key: '',
        selector: ':root',
        childSelector: undefined,
        declarations: [{ name: 'container', value: '--intrct-root / scroll-state' }],
      });
      expect(containerRules(cssRules)[0].container).toBe(
        '--intrct-root style(--intrct-scrl-root-y-80px: 1) and scroll-state(scrolled: block-end)',
      );
    });

    it('maps the direction and axis to logical scroll-state values', () => {
      const { cssRules } = generateOf(scrollState({ direction: 'start', axis: 'x' }));

      expect(containerRules(cssRules)[0].container).toBe(
        '--intrct-root style(--intrct-scrl-root-x-0px: 1) and scroll-state(scrolled: inline-start)',
      );
    });

    it('declares the container once per host', () => {
      const { cssRules } = generateOf(
        scrollState({ offset: 80, direction: 'end' }),
        scrollState({ offset: 80, direction: 'start' }, [{ ...frost, effectId: 'b', key: 'b' }]),
      );

      expect(cssRules.filter((rule) => rule.declarations[0]?.name === 'container')).toHaveLength(1);
    });

    it('makes a self scroller its own scroll-state container', () => {
      const { cssRules } = generateOf(
        scrollState({ direction: 'end', scroller: 'self' }, [
          { ...frost, key: undefined, selector: '.item' },
        ]),
      );

      expect(cssRules).toContainEqual(
        expect.objectContaining({
          key: 'header',
          childSelector: '> :first-child',
          declarations: [{ name: 'container', value: '--intrct-scrl-s / scroll-state' }],
        }),
      );
      expect(containerRules(cssRules)[0].container).toBe(
        '--intrct-scrl-s style(--intrct-scrl-self-y-0px: 1) and scroll-state(scrolled: block-end)',
      );
    });

    it('leaves a nearest scroller to the runtime, since CSS cannot select it', () => {
      const { cssRules, atProperty } = generateOf(
        scrollState({ direction: 'end', scroller: 'nearest' }),
      );

      expect(containerRules(cssRules)).toEqual([]);
      expect(hostRules(cssRules)).toEqual([]);
      expect(atProperty.join()).not.toContain('--intrct-scrl-');
    });
  });

  describe('runtime only', () => {
    it.each([
      ['a one-way stateAction', [{ ...frost, stateAction: 'add' }]],
      [
        'a TimeEffect',
        [{ effectId: 'fade', duration: 300, keyframeEffect: { name: 'fade', keyframes: [{}] } }],
      ],
    ])('writes no threshold for %s', (_, effects) => {
      const { cssRules, keyframes } = generateOf(scrollState({ offset: 80 }, effects));

      expect(containerRules(cssRules)).toEqual([]);
      expect(hostRules(cssRules).some((rule) => rule.selector === ':root')).toBe(false);
      expect(keyframes.has('intrct-scrl-root-y-80px')).toBe(false);
    });

    it('writes no container rule for the one-way states of an interaction with a toggled one', () => {
      const { cssRules } = generateOf(
        scrollState({ offset: 80 }, [frost, { ...frost, effectId: 'add', stateAction: 'add' }]),
      );

      expect(containerRules(cssRules).map(({ key }) => key)).toEqual(['header-bg']);
      expect(cssRules.find((rule) => rule.states?.includes('add'))).toBeDefined();
    });
  });
});

describe('CSSRuleToString', () => {
  it('replaces the key selector with `selector`', () => {
    expect(
      CSSRuleToString({ key: '', selector: ':root', declarations: [{ name: 'a', value: 1 }] }),
    ).toBe(':root {\n  a: 1;\n}');
  });

  it('wraps a rule in @container, then @supports, then @media', () => {
    expect(
      CSSRuleToString({
        key: 'k',
        declarations: [{ name: 'a', value: 1 }],
        container: 'style(--x: 1)',
        supports: '(display: grid)',
        media: '(min-width: 1px)',
      }),
    ).toBe(
      '@media (min-width: 1px) {\n@supports (display: grid) {\n@container style(--x: 1) {\n[data-interact-key="k"] {\n  a: 1;\n}\n}\n}\n}',
    );
  });
});
