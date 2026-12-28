import { describe, expect, it } from 'vitest';
import { generate, _generate } from '../src/core/css';
import { getScrollerId, SCROLL_TIMELINE_SUPPORTS } from '../src/core/cssUtils';
import type { CSSRuleData, Interaction } from '../src/types';

describe('css.generate scrollState', () => {
  const options = { reducedMotionPolicy: 'ignore' as const };
  const range = (offset: string) =>
    `calc(${offset} + 0.1px) max(calc(${offset} + 1px), calc(100% + 1px))`;
  const color = {
    effectId: 'colored',
    transition: { duration: 200, styleProperties: [{ name: 'color', value: 'red' }] },
  };
  const slide = {
    effectId: 'slide',
    duration: 300,
    fill: 'both' as const,
    keyframeEffect: { name: 'slide', keyframes: [{ translate: '0 0' }, { translate: '0 -100%' }] },
  };
  const triggeredSlide = 'slide 300ms 0ms linear both 1 var(--intrct-trggr-ply-stt, paused)';
  const scrollState = (
    params: Interaction['params'],
    effects: Interaction['effects'],
    rest: Partial<Interaction> = {},
  ): Interaction => ({ key: 'header', trigger: 'scrollState', params, effects, ...rest });
  // the preludes of each rule's nested @container rules
  const containersOf = (cssRules: CSSRuleData[]) =>
    cssRules
      .filter(({ containers }) => containers)
      .map(({ containers }) =>
        Object.entries(containers!).map(([name, query]) => (name ? `${name} ${query}` : query)),
      );
  const rulesOf = (cssRules: CSSRuleData[], childSelector: string) =>
    cssRules.filter((rule) => rule.key === undefined && rule.childSelector === childSelector);
  const declarationsNamed = (cssRules: CSSRuleData[], name: string) =>
    cssRules.flatMap(({ declarations }) =>
      declarations.filter((declaration) => declaration.name === name),
    );
  const listsSelectorsOf = (listsRule: string) =>
    listsRule.slice(0, listsRule.indexOf(' {')).split(', ');

  describe('state effects', () => {
    it('applies the state in the root container past the offset threshold', () => {
      const { cssRules, atProperty, keyframes, listsRule, triggerPlayStateRule } = _generate(
        { interactions: [scrollState({ offset: 80 }, [color])] },
        options,
      );

      expect(cssRules).toContainEqual({
        key: 'header',
        media: '',
        selectorCondition: '',
        childSelector: '> :first-child',
        containers: { '--intrct-rt': 'style(--intrct-scrll-0: 1)' },
        declarations: [{ name: 'color', value: 'red' }],
      });
      // the runtime fallback still toggles the state
      expect(cssRules.some(({ states }) => states?.includes('colored'))).toBe(true);
      expect(rulesOf(cssRules, ':root')).toEqual([
        {
          childSelector: ':root',
          declarations: [{ name: 'container-name', value: '--intrct-rt' }],
        },
        {
          childSelector: ':root',
          supports: SCROLL_TIMELINE_SUPPORTS,
          declarations: [
            { name: '--anm-0', value: 'intrct-scrll-0 auto linear' },
            { name: '--anm-tmln-0', value: 'scroll(root block)' },
            { name: '--anm-rng-0', value: range('80px') },
          ],
        },
      ]);
      expect(atProperty).toContain(
        '@property --intrct-scrll-0 { syntax: "<integer>"; inherits: false; initial-value: 0; }',
      );
      expect(keyframes.get('intrct-scrll-0')).toEqual([
        { '--intrct-scrll-0': 1 },
        { '--intrct-scrll-0': 1 },
      ]);
      expect(listsSelectorsOf(listsRule)).toContain(':root');
      expect(listsRule).toContain('  animation: var(--anm-0);');
      expect(triggerPlayStateRule).toBe('');
    });

    it("assigns the root all of the config's lists, in the config's single lists rule", () => {
      const { listsRule } = _generate(
        { interactions: [scrollState({ offset: 80 }, [color])] },
        options,
      );

      expect(listsRule).toBe(
        [
          '[data-interact-key="header"] > :first-child, :root {',
          '  animation: var(--anm-0);',
          '  animation-composition: var(--anm-cmps-0);',
          '  animation-timeline: var(--anm-tmln-0);',
          '  animation-range: var(--anm-rng-0);',
          '  animation-trigger: var(--anm-trggr-0);',
          '  transition: var(--trns-0);',
          '}',
        ].join('\n'),
      );
    });

    it('shares a threshold between interactions with the same offset and axis', () => {
      const { cssRules, listsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [color]),
            scrollState({ offset: 80 }, [{ ...color, key: 'logo' }]),
            scrollState({ offset: 80, axis: 'x' }, [{ ...color, key: 'nav' }]),
          ],
        },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['--intrct-rt style(--intrct-scrll-0: 1)'],
        ['--intrct-rt style(--intrct-scrll-0: 1)'],
        ['--intrct-rt style(--intrct-scrll-1: 1)'],
      ]);
      expect(declarationsNamed(cssRules, '--anm-tmln-1')).toEqual([
        { name: '--anm-tmln-1', value: 'scroll(root inline)' },
      ]);
      expect(listsSelectorsOf(listsRule)).toContain(':root');
      expect(listsRule).toContain('  animation: var(--anm-0), var(--anm-1);');
    });

    it('serializes length-percentage offsets', () => {
      const { cssRules } = _generate(
        {
          interactions: [
            scrollState({ offset: { value: 10, unit: 'vh' } }, [color]),
            scrollState({ offset: { value: 15, unit: 'percentage' } }, [color]),
          ],
        },
        options,
      );

      expect(declarationsNamed(cssRules, '--anm-rng-0')[0].value).toBe(range('10vh'));
      expect(declarationsNamed(cssRules, '--anm-rng-1')[0].value).toBe(range('15%'));
    });

    it('also requires the scroll direction when one is set', () => {
      const { cssRules } = _generate(
        { interactions: [scrollState({ offset: 120, direction: 'start' }, [color])] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['--intrct-rt style(--intrct-scrll-0: 1) and scroll-state(scrolled: block-start)'],
      ]);
      expect(rulesOf(cssRules, ':root')[0]).toEqual({
        childSelector: ':root',
        declarations: [
          { name: 'container-name', value: '--intrct-rt' },
          { name: 'container-type', value: 'scroll-state' },
        ],
      });
    });

    it('sets the container of the root once', () => {
      const { cssRules } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [color]),
            scrollState({ offset: 120, direction: 'end' }, [{ ...color, key: 'logo' }]),
            scrollState({ offset: 160, direction: 'start' }, [{ ...color, key: 'nav' }]),
          ],
        },
        options,
      );

      expect(declarationsNamed(cssRules, 'container-name')).toHaveLength(1);
      expect(declarationsNamed(cssRules, 'container-type')).toHaveLength(1);
    });

    it('queries only the scroll-state for a direction from the start', () => {
      const { cssRules, atProperty, keyframes, listsRule, triggerPlayStateRule } = _generate(
        { interactions: [scrollState({ direction: 'end', axis: 'x' }, [color])] },
        options,
      );

      // with an always true style() term, so Chromium keeps re-evaluating the container's style() queries nearby
      expect(containersOf(cssRules)).toEqual([
        [
          '--intrct-rt scroll-state(scrollable: inline-start) and scroll-state(scrolled: inline-end) and (not style(--intrct-nn: 1))',
        ],
      ]);
      expect(atProperty.join('\n')).not.toContain('--intrct-scrll');
      expect([...keyframes.keys()]).toEqual([]);
      expect(listsRule).not.toContain(':root');
      expect(triggerPlayStateRule).toBe('');
    });

    it('probes the container query features of its queries on <head>, for the runtime', () => {
      const probesOf = (...interactions: Interaction[]) =>
        _generate({ interactions }, options).containerQueryProbeRules;
      const scrolledQuery = 'scroll-state(scrolled: none) or (not scroll-state(scrolled: none))';

      const styleProbes = [
        { childSelector: ':root', declarations: [{ name: '--intrct-prb-styl', value: 0 }] },
        {
          childSelector: 'head',
          containers: { '': 'style(--intrct-prb-styl: 0)' },
          declarations: [{ name: '--intrct-prb-styl', value: 1 }],
        },
      ];

      expect(probesOf(scrollState({ offset: 80 }, [slide]))).toEqual([]);
      expect(probesOf(scrollState({ offset: 80 }, [color]))).toEqual(styleProbes);
      // a scroll-state() query has a style() term too
      expect(probesOf(scrollState({ scroller: { containerName: 'main' } }, [color]))).toEqual(
        styleProbes,
      );
      expect(
        probesOf(
          scrollState({ direction: 'end' }, [color]),
          scrollState({ offset: 80, scroller: { scrollerSelector: '#main' } }, [color]),
        ),
      ).toEqual([
        {
          childSelector: ':root',
          declarations: [
            { name: '--intrct-prb-styl', value: 0 },
            { name: '--intrct-prb-scrlld', value: 0 },
            { name: 'container-type', value: 'scroll-state' },
          ],
        },
        styleProbes[1],
        {
          childSelector: 'head',
          containers: { '': scrolledQuery },
          declarations: [{ name: '--intrct-prb-scrlld', value: 1 }],
        },
      ]);
      expect(
        generate({ interactions: [scrollState({ direction: 'end' }, [color])] }, options),
      ).toContain(`@container ${scrolledQuery} {\nhead {\n  --intrct-prb-scrlld: 1;\n}\n}`);
    });

    it('nests the scroll-state container in the effect container conditions', () => {
      const { cssRules } = _generate(
        {
          conditions: { wide: { type: 'container', predicate: '(min-width: 300px)' } },
          interactions: [scrollState({ offset: 80 }, [{ ...color, conditions: ['wide'] }])],
        },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['((min-width: 300px))'],
        ['((min-width: 300px))'],
        ['((min-width: 300px))', '--intrct-rt style(--intrct-scrll-0: 1)'],
      ]);
    });

    it("doesn't apply the interaction container conditions to the effects", () => {
      const { cssRules } = _generate(
        {
          conditions: { wide: { type: 'container', predicate: '(min-width: 300px)' } },
          interactions: [scrollState({ offset: 80 }, [color], { conditions: ['wide'] })],
        },
        options,
      );

      expect(containersOf(cssRules)).toEqual([['--intrct-rt style(--intrct-scrll-0: 1)']]);
    });

    it('applies the state of an effect only where no later effect on its target wins the cascade', () => {
      const { cssRules } = _generate(
        {
          conditions: {
            desktop: { type: 'media', predicate: 'min-width: 900px' },
            tablet: { type: 'media', predicate: 'min-width: 600px' },
          },
          interactions: [
            scrollState({ offset: 80 }, [
              {
                ...color,
                effectId: 'faded',
                transition: { duration: 200, styleProperties: [{ name: 'opacity', value: '0' }] },
              },
              { ...color, effectId: 'tablet', conditions: ['tablet'] },
              { ...color, effectId: 'desktop', conditions: ['desktop'] },
              { ...color, key: 'logo', effectId: 'logo' },
            ]),
          ],
        },
        options,
      );
      const flag = '--intrct-stt-0';
      expect(cssRules.filter(({ declarations }) => declarations[0].name === flag)).toEqual([
        { key: 'header', media: '', declarations: [{ name: flag, value: 1 }] },
        { key: 'header', media: '(min-width: 600px)', declarations: [{ name: flag, value: 2 }] },
        { key: 'header', media: '(min-width: 900px)', declarations: [{ name: flag, value: 3 }] },
      ]);
      const threshold = '--intrct-rt style(--intrct-scrll-0: 1)';
      expect(containersOf(cssRules).filter(([first]) => first === threshold)).toEqual([
        [threshold, `style(${flag}: 1)`],
        [threshold, `style(${flag}: 2)`],
        [threshold, `style(${flag}: 3)`],
        [threshold], // logo
      ]);
      expect(cssRules.some(({ media }) => media?.includes('not'))).toBe(false);
    });

    it('uses direct CSS when later effects cover all earlier properties', () => {
      const blue = {
        effectId: 'blue',
        transition: { duration: 200, styleProperties: [{ name: 'color', value: 'blue' }] },
      };
      const { cssRules } = _generate(
        { interactions: [scrollState({ offset: 80 }, [color, blue])] },
        { reducedMotionPolicy: 'collapse' },
      );
      const containerRules = cssRules.filter(({ containers }) => containers);

      expect(containerRules.every(({ containers }) => Object.keys(containers!).length === 1)).toBe(
        true,
      );
      expect(containerRules.map(({ declarations }) => declarations[0].value)).toEqual([
        'red',
        'red',
        'blue',
        'blue',
      ]);
      expect(declarationsNamed(cssRules, '--intrct-stt-0')).toEqual([]);
    });

    it('lets a non-state effect win, except where reduced motion cancels it', () => {
      const css = generate(
        {
          interactions: [scrollState({}, [color, { ...slide, reducedMotionPolicy: 'cancel' }])],
        },
        { ...options, configIndex: 2 },
      );
      expect(css).toContain(
        '@media (prefers-reduced-motion: no-preference) {\n[data-interact-key="header"] {\n  --intrct-stt-c2-0: 2;',
      );
      expect(css).toContain(
        '@container style(--intrct-stt-c2-0: 1) {\n[data-interact-key="header"] > :first-child {\n  color: red;',
      );
      expect(css).not.toContain('style(--intrct-stt-c2-0: 2)');
    });

    it.each([
      [false, {}],
      [true, { selector: '.nested' }],
      [true, { listContainer: '.items' }],
    ] as const)(
      'keeps only the runtime state selectors without a reliable wrapper (%s, %o)',
      (useFirstChild, target) => {
        const { cssRules } = _generate(
          {
            interactions: [
              scrollState({}, [
                { ...color, ...target },
                { ...target, transitionProperties: [{ name: 'opacity', value: '0' }] },
              ]),
            ],
          },
          { ...options, useFirstChild },
        );
        expect(containersOf(cssRules)).toEqual([]);
        expect(
          cssRules.filter(
            ({ states, childSelector }) =>
              states || childSelector?.includes('[data-interact-effect~='),
          ),
        ).toHaveLength(2);
      },
    );

    it('isolates gates across interactions and keeps the same gate across motion variants', () => {
      const interaction = scrollState({}, [
        color,
        { transitionProperties: [{ name: 'opacity', value: '0' }] },
      ]);
      const { cssRules } = _generate({ interactions: [interaction, interaction] });
      const flags = cssRules.filter(({ key, childSelector }) => key && !childSelector);
      expect(new Set(flags.map(({ declarations }) => declarations[0].name)).size).toBe(2);
      expect(flags.map(({ declarations }) => declarations[0].value)).toEqual([
        1, 1, 2, 2, 1, 1, 2, 2,
      ]);
    });

    it.each([
      ['a selector condition', { type: 'selector' as const, predicate: '.active' }],
      ['a container condition', { type: 'container' as const, predicate: '(min-width: 300px)' }],
    ])(
      'leaves the state of an effect overridden by a later one with %s to the runtime',
      (_, condition) => {
        const { cssRules } = _generate(
          {
            conditions: { later: condition },
            interactions: [
              scrollState({ offset: 80 }, [
                color,
                {
                  transitionProperties: [{ name: 'opacity', value: '0' }],
                  effectId: 'later',
                  conditions: ['later'],
                },
              ]),
            ],
          },
          options,
        );

        expect(
          cssRules.filter(({ containers }) =>
            Object.values(containers || {}).some((query) => query.includes('scrl')),
          ),
        ).toHaveLength(0);
        expect(cssRules.some(({ states }) => states?.includes('colored'))).toBe(true);
      },
    );

    it('keeps the collapsed state of reduced motion', () => {
      const css = generate({ interactions: [scrollState({ offset: 80 }, [color])] });

      expect(css).toContain(
        '@media (prefers-reduced-motion: reduce) {\n@container --intrct-rt style(--intrct-scrll-0: 1) {\n[data-interact-key="header"] > :first-child {\n  color: red;\n}\n}\n}',
      );
    });

    it.each([
      ['a one-way state action', scrollState({ offset: 80 }, [{ ...color, stateAction: 'add' }])],
      ['an element scroller', scrollState({ offset: 80, scroller: 'self' }, [color])],
      ['the nearest scroller', scrollState({ offset: 80, scroller: 'nearest' }, [color])],
    ])('leaves %s to the runtime', (_, interaction) => {
      const { cssRules, atProperty, listsRule, triggerPlayStateRule } = _generate(
        { interactions: [interaction] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([]);
      expect(cssRules.some(({ states }) => states?.includes('colored'))).toBe(true);
      expect(cssRules.every(({ key }) => key !== undefined)).toBe(true);
      expect(atProperty.join('\n')).not.toContain('intrct');
      expect(listsRule).not.toContain(':root');
      expect(triggerPlayStateRule).toBe('');
    });
  });

  describe('time effects', () => {
    it('plays the animation by a timeline trigger on the root', () => {
      const { cssRules, atProperty, listsRule, triggerPlayStateRule } = _generate(
        { interactions: [scrollState({ offset: 80 }, [slide])] },
        options,
      );

      expect(cssRules).toMatchObject([
        {
          childSelector: ':root',
          declarations: [
            {
              name: '--tmln-trggr-0',
              value: `--intrct-trggr-0 scroll(root block) ${range('80px')}`,
            },
          ],
        },
        {
          key: 'header',
          media: '',
          selectorCondition: '',
          childSelector: '> :first-child',
          declarations: [
            { name: '--anm-0', value: triggeredSlide },
            { name: '--anm-trggr-0', value: '--intrct-trggr-0 play-forwards play-backwards' },
          ],
        },
      ]);
      expect(atProperty).toContain(
        '@property --anm-trggr-0 { syntax: "*"; inherits: false; initial-value: none; }',
      );
      expect(atProperty).toContain(
        '@property --tmln-trggr-0 { syntax: "*"; inherits: false; initial-value: --_ none; }',
      );
      // a threshold and the container are only needed by state effects
      expect(atProperty.join('\n')).not.toContain('--intrct-scrll');
      expect(listsSelectorsOf(listsRule)).toEqual([
        '[data-interact-key="header"] > :first-child',
        ':root',
      ]);
      expect(listsRule).toContain('  timeline-trigger: var(--tmln-trggr-0);\n}');
      expect(triggerPlayStateRule).toBe(
        [
          '@supports ((animation-trigger: --x play) and (animation-timeline: scroll()) and (animation-range: 0% 100%)) {',
          ':root {',
          '  --intrct-trggr-ply-stt: running;',
          '}',
          '}',
        ].join('\n'),
      );
    });

    it.each([
      ['once', 'play'],
      ['repeat', 'replay reset'],
      ['state', 'play pause'],
    ] as const)('maps triggerType %s to the %s actions', (triggerType, actions) => {
      const { cssRules } = _generate(
        { interactions: [scrollState({ offset: 80 }, [{ ...slide, triggerType }])] },
        options,
      );

      expect(declarationsNamed(cssRules, '--anm-trggr-0')[0].value).toBe(
        `--intrct-trggr-0 ${actions}`,
      );
    });

    it('leaves an animation in a scroll direction paused for the runtime', () => {
      const { cssRules, atProperty, listsRule, triggerPlayStateRule } = _generate(
        { interactions: [scrollState({ offset: 120, direction: 'end' }, [slide])] },
        options,
      );

      expect(cssRules).toHaveLength(1);
      expect(cssRules[0].declarations).toMatchObject([
        { name: '--anm-0', value: 'slide 300ms 0ms linear both 1 paused' },
      ]);
      expect(atProperty.join('\n')).not.toContain('--tmln-trggr');
      expect(listsRule).not.toContain('timeline-trigger');
      expect(triggerPlayStateRule).toBe('');
    });

    it('still generates the state effects of an interaction with a scroll direction', () => {
      const { cssRules } = _generate(
        { interactions: [scrollState({ offset: 120, direction: 'end' }, [slide, color])] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['--intrct-rt style(--intrct-scrll-0: 1) and scroll-state(scrolled: block-end)'],
      ]);
      expect(declarationsNamed(cssRules, '--anm-trggr-0')).toEqual([]);
    });

    it('shares a trigger between interactions with the same offset and axis', () => {
      const { cssRules, listsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [slide]),
            scrollState({ offset: 80 }, [{ ...slide, key: 'logo' }]),
            scrollState({ offset: 120 }, [{ ...slide, key: 'nav' }]),
          ],
        },
        options,
      );

      expect(declarationsNamed(cssRules, '--anm-trggr-0').map(({ value }) => value)).toEqual([
        '--intrct-trggr-0 play-forwards play-backwards',
        '--intrct-trggr-0 play-forwards play-backwards',
        '--intrct-trggr-1 play-forwards play-backwards',
      ]);
      expect(rulesOf(cssRules, ':root').flatMap(({ declarations }) => declarations)).toEqual([
        { name: '--tmln-trggr-0', value: `--intrct-trggr-0 scroll(root block) ${range('80px')}` },
        { name: '--tmln-trggr-1', value: `--intrct-trggr-1 scroll(root block) ${range('120px')}` },
      ]);
      expect(listsRule).toContain('timeline-trigger: var(--tmln-trggr-0), var(--tmln-trggr-1);');
    });

    it("lists animation-trigger for all of the config's targets, after the animation shorthand", () => {
      const { listsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [slide]),
            { key: 'card', trigger: 'hover', effects: [{ ...slide, effectId: 'hovered' }] },
          ],
        },
        options,
      );

      expect(listsRule).toContain(
        [
          '[data-interact-key="header"] > :first-child, :root, [data-interact-key="card"] > :first-child {',
          '  animation: var(--anm-0);',
          '  animation-composition: var(--anm-cmps-0);',
          '  animation-timeline: var(--anm-tmln-0);',
          '  animation-range: var(--anm-rng-0);',
          '  animation-trigger: var(--anm-trggr-0);',
        ].join('\n'),
      );
    });

    it("lines up the triggers with a sequence's animations in the list", () => {
      const { cssRules, atProperty } = _generate(
        {
          interactions: [
            {
              key: 'header',
              trigger: 'hover',
              sequences: [{ offset: 100, effects: [slide, { ...slide, effectId: 'slide2' }] }],
            },
            scrollState({ offset: 80 }, [{ ...slide, effectId: 'slide3' }]),
          ],
        },
        options,
      );

      expect(declarationsNamed(cssRules, '--anm-trggr-0')).toEqual([
        { name: '--anm-trggr-0', value: 'var(--anm-trggr-slot-0), var(--anm-trggr-slot-1)' },
      ]);
      expect(atProperty).toContain(
        '@property --anm-trggr-slot-1 { syntax: "*"; inherits: false; initial-value: none; }',
      );
      expect(declarationsNamed(cssRules, '--anm-trggr-1')[0].value).toBe(
        '--intrct-trggr-0 play-forwards play-backwards',
      );
    });

    it('resets the trigger of an effect overridden by a runtime-only one', () => {
      const { cssRules } = _generate(
        {
          conditions: { wide: { type: 'media', predicate: 'min-width: 800px' } },
          interactions: [
            scrollState({ offset: 80 }, [
              slide,
              { duration: 300, customEffect: () => {}, conditions: ['wide'] },
            ]),
          ],
        },
        options,
      );

      expect(cssRules.at(-1)!.declarations).toEqual([
        { name: '--anm-0', value: 'none' },
        { name: '--anm-trggr-0', value: 'none' },
      ]);
    });

    it('leaves sequences to the runtime', () => {
      const { cssRules, atProperty, triggerPlayStateRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [], {
              sequences: [{ offset: 100, effects: [slide, { ...slide, key: 'logo' }] }],
            }),
          ],
        },
        options,
      );

      expect(cssRules.length).toBeGreaterThan(0);
      expect(cssRules.every(({ key }) => key !== undefined)).toBe(true);
      expect(JSON.stringify(cssRules)).not.toContain('--intrct-trggr');
      expect(atProperty.join('\n')).not.toContain('--tmln-trggr');
      expect(triggerPlayStateRule).toBe('');
    });
  });

  describe('multiple configs', () => {
    it('suffixes the scroll-state names with the config index and concatenates the lists', () => {
      const { cssRules, keyframes, listsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [color]),
            scrollState({ offset: 80 }, [{ ...slide, key: 'logo' }]),
          ],
        },
        { ...options, configIndex: 1 },
      );

      expect(containersOf(cssRules)).toEqual([['--intrct-rt style(--intrct-scrll-c1-0: 1)']]);
      expect(keyframes.has('intrct-scrll-c1-0')).toBe(true);
      expect(declarationsNamed(cssRules, '--anm-trggr-c1-0')[0].value).toBe(
        '--intrct-trggr-c1-0 play-forwards play-backwards',
      );
      expect(listsSelectorsOf(listsRule)).toContain(':root');
      expect(listsRule).toContain(
        '  --anm-c1: var(--anm-c1-0);\n  animation: var(--anm-c0), var(--anm-c1);',
      );
      expect(listsRule).toContain('timeline-trigger: var(--tmln-trggr-c0), var(--tmln-trggr-c1);');
      expect(listsRule).toContain('animation-trigger: var(--anm-trggr-c0), var(--anm-trggr-c1);');
    });
  });

  describe('scrollers other than the root', () => {
    const id = getScrollerId('#main');

    it('applies a state in the container of a scroller given by its selector', () => {
      const { cssRules, listsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80, scroller: { scrollerSelector: '#main' } }, [color]),
          ],
        },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        [`--intrct-scrllr-${id} style(--intrct-scrll-0: 1)`],
      ]);
      expect(rulesOf(cssRules, '#main')).toEqual([
        {
          childSelector: '#main',
          declarations: [{ name: 'container-name', value: `--intrct-scrllr-${id}` }],
        },
        {
          childSelector: '#main',
          supports: SCROLL_TIMELINE_SUPPORTS,
          declarations: [
            { name: '--anm-0', value: 'intrct-scrll-0 auto linear' },
            { name: '--anm-tmln-0', value: 'scroll(self block)' },
            { name: '--anm-rng-0', value: range('80px') },
          ],
        },
      ]);
      expect(rulesOf(cssRules, ':root')).toEqual([]);
      expect(listsSelectorsOf(listsRule)).toEqual([
        '[data-interact-key="header"] > :first-child',
        '#main',
      ]);
      expect(listsRule).toContain('  animation: var(--anm-0);');
    });

    it('queries the container the page names, without setting it', () => {
      const { cssRules } = _generate(
        {
          interactions: [
            scrollState(
              {
                offset: 80,
                direction: 'end',
                scroller: { scrollerSelector: '#main', containerName: 'main' },
              },
              [color],
            ),
          ],
        },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['main style(--intrct-scrll-0: 1) and scroll-state(scrolled: block-end)'],
      ]);
      expect(declarationsNamed(cssRules, 'container-name')).toEqual([]);
      expect(declarationsNamed(cssRules, 'container-type')).toEqual([]);
      expect(declarationsNamed(cssRules, '--anm-tmln-0')[0].value).toBe('scroll(self block)');
    });

    it('sets the container type of a generated container for a direction', () => {
      const { cssRules } = _generate(
        {
          interactions: [
            scrollState({ direction: 'start', scroller: { scrollerSelector: '#main' } }, [color]),
          ],
        },
        options,
      );

      expect(rulesOf(cssRules, '#main')).toEqual([
        {
          childSelector: '#main',
          declarations: [
            { name: 'container-name', value: `--intrct-scrllr-${id}` },
            { name: 'container-type', value: 'scroll-state' },
          ],
        },
      ]);
    });

    it('plays an animation by a timeline trigger on the scroller', () => {
      const { cssRules } = _generate(
        {
          interactions: [
            scrollState({ offset: 80, scroller: { scrollerSelector: '#main' } }, [slide]),
          ],
        },
        options,
      );

      expect(rulesOf(cssRules, '#main')).toEqual([
        {
          childSelector: '#main',
          declarations: [
            {
              name: '--tmln-trggr-0',
              value: `--intrct-trggr-0 scroll(self block) ${range('80px')}`,
            },
          ],
        },
      ]);
      expect(declarationsNamed(cssRules, '--anm-trggr-0')[0].value).toBe(
        '--intrct-trggr-0 play-forwards play-backwards',
      );
    });

    it('names the containers of different selectors differently', () => {
      const { cssRules } = _generate(
        {
          interactions: [
            scrollState({ offset: 80, scroller: { scrollerSelector: '#Ab' } }, [color]),
            scrollState({ offset: 80, scroller: { scrollerSelector: '#BA' } }, [
              { ...color, key: 'nav' },
            ]),
          ],
        },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        [`--intrct-scrllr-${getScrollerId('#Ab')} style(--intrct-scrll-0: 1)`],
        [`--intrct-scrllr-${getScrollerId('#BA')} style(--intrct-scrll-1: 1)`],
      ]);
      expect(declarationsNamed(rulesOf(cssRules, '#BA'), '--anm-0')).toEqual([
        { name: '--anm-0', value: 'intrct-scrll-1 auto linear' },
      ]);
    });

    it("doesn't share thresholds or triggers between scrollers", () => {
      const { cssRules, listsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [color, { ...slide, key: 'footer' }]),
            scrollState({ offset: 80, scroller: { scrollerSelector: '#main' } }, [
              { ...color, key: 'logo' },
              { ...slide, key: 'aside' },
            ]),
            scrollState({ offset: 80, scroller: { scrollerSelector: '#main' } }, [
              { ...color, key: 'nav' },
            ]),
          ],
        },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['--intrct-rt style(--intrct-scrll-0: 1)'],
        [`--intrct-scrllr-${id} style(--intrct-scrll-1: 1)`],
        [`--intrct-scrllr-${id} style(--intrct-scrll-1: 1)`],
      ]);
      expect(declarationsNamed(rulesOf(cssRules, ':root'), '--tmln-trggr-0')[0].value).toBe(
        `--intrct-trggr-0 scroll(root block) ${range('80px')}`,
      );
      expect(declarationsNamed(rulesOf(cssRules, '#main'), '--tmln-trggr-0')[0].value).toBe(
        `--intrct-trggr-1 scroll(self block) ${range('80px')}`,
      );
      // a single lists rule, which lists both scrollers
      expect(listsRule.match(/\{/g)).toHaveLength(1);
      expect(listsSelectorsOf(listsRule)).toEqual(expect.arrayContaining([':root', '#main']));
    });

    it.each([
      [
        'without a direction',
        undefined,
        'main scroll-state(scrollable: block-start) and (not style(--intrct-nn: 1))',
      ],
      [
        'with a direction',
        'end' as const,
        'main scroll-state(scrollable: block-start) and scroll-state(scrolled: block-end) and (not style(--intrct-nn: 1))',
      ],
    ])(
      'queries only the scroll-state of a named container from the start, %s',
      (_, direction, container) => {
        const { cssRules, atProperty, triggerPlayStateRule } = _generate(
          {
            interactions: [
              scrollState({ direction, scroller: { containerName: 'main' } }, [color]),
            ],
          },
          options,
        );

        expect(containersOf(cssRules)).toEqual([[container]]);
        expect(cssRules.every(({ key }) => key !== undefined)).toBe(true);
        expect(atProperty.join('\n')).not.toContain('intrct');
        expect(triggerPlayStateRule).toBe('');
      },
    );

    it.each([
      [
        'a state past an offset of a named container',
        scrollState({ offset: 80, scroller: { containerName: 'main' } }, [color]),
      ],
      [
        'an animation of a named container in a direction',
        scrollState({ direction: 'end', scroller: { containerName: 'main' } }, [slide]),
      ],
      [
        'a scroller without a selector or name',
        scrollState({ scroller: {} as { scrollerSelector: string } }, [color]),
      ],
    ])('leaves %s to the runtime', (_, interaction) => {
      const { cssRules, listsRule, triggerPlayStateRule } = _generate(
        { interactions: [interaction] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([]);
      expect(listsRule).not.toContain('timeline-trigger');
      expect(triggerPlayStateRule).toBe('');
    });

    it('plays an animation of a named container by a timeline trigger on its source', () => {
      const { cssRules, listsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80, scroller: { containerName: 'main' } }, [
              { ...slide, key: 'logo' },
            ]),
          ],
        },
        { ...options, useFirstChild: false },
      );

      expect(cssRules[0]).toMatchObject({
        key: 'header',
        declarations: [
          {
            name: '--tmln-trggr-0',
            value: `--intrct-trggr-0 scroll(nearest block) ${range('80px')}`,
          },
        ],
      });
      expect(declarationsNamed(cssRules, '--anm-trggr-0')[0].value).toBe(
        '--intrct-trggr-0 play-forwards play-backwards',
      );
      expect(declarationsNamed(cssRules, 'container-name')).toEqual([]);
      expect(listsRule).toContain('[data-interact-key="logo"], [data-interact-key="header"] {');
      expect(listsRule).toContain('timeline-trigger: var(--tmln-trggr-0);');
    });

    it('gives each source of a named container its own triggers', () => {
      const { cssRules } = _generate(
        {
          interactions: [
            scrollState({ offset: 80, scroller: { containerName: 'main' } }, [slide]),
            scrollState({ offset: 120, scroller: { containerName: 'main' } }, [slide]),
            scrollState({ offset: 80, scroller: { containerName: 'main' } }, [slide], {
              key: 'footer',
            }),
          ],
        },
        { ...options, useFirstChild: false },
      );
      const triggersOf = (key: string) =>
        cssRules
          .filter((rule) => rule.key === key)
          .flatMap(({ declarations }) =>
            declarations.filter(({ name }) => name.startsWith('--tmln-trggr')),
          );

      expect(triggersOf('header')).toEqual([
        {
          name: '--tmln-trggr-0',
          value: `--intrct-trggr-0 scroll(nearest block) ${range('80px')}`,
        },
        {
          name: '--tmln-trggr-1',
          value: `--intrct-trggr-1 scroll(nearest block) ${range('120px')}`,
        },
      ]);
      expect(triggersOf('footer')).toEqual([
        {
          name: '--tmln-trggr-0',
          value: `--intrct-trggr-2 scroll(nearest block) ${range('80px')}`,
        },
      ]);
    });
  });

  it('adds no scroll-state CSS to configs without scrollState', () => {
    const css = generate({
      interactions: [{ key: 'card', trigger: 'hover', effects: [slide, color] }],
    });

    expect(css).not.toContain('intrct');
    expect(css).not.toContain('timeline-trigger');
    expect(css).not.toMatch(/--anm-trggr-\d+:/);
    expect(css).not.toContain('@container');
    expect(css).not.toContain('@supports');
  });
});

describe('css.generate container conditions', () => {
  it("wraps the effect rules in the effect's container query, but not the interaction's", () => {
    const css = generate(
      {
        conditions: {
          wide: { type: 'container', predicate: '(min-width: 300px)' },
          tall: { type: 'container', predicate: '(min-height: 200px)' },
          sidebar: { type: 'container', predicate: '(max-width: 100px)' },
        },
        interactions: [
          {
            key: 'card',
            trigger: 'hover',
            conditions: ['sidebar'],
            effects: [
              {
                effectId: 'colored',
                conditions: ['wide', 'tall'],
                transition: { duration: 200, styleProperties: [{ name: 'color', value: 'red' }] },
              },
            ],
          },
        ],
      },
      { reducedMotionPolicy: 'ignore' },
    );

    expect(css).toContain(
      '@container ((min-width: 300px)) and ((min-height: 200px)) {\n[data-interact-key="card"] > :first-child {\n  --trns-0: color 200ms ease;\n}\n}',
    );
    expect(css).not.toContain('max-width');
  });

  it('nests the query of a named container in the unnamed ones', () => {
    const css = generate(
      {
        conditions: {
          wide: { type: 'container', predicate: '(min-width: 300px)' },
          sidebar: { type: 'container', predicate: 'sidebar (max-width: 200px)' },
        },
        interactions: [
          {
            key: 'card',
            trigger: 'hover',
            effects: [
              {
                effectId: 'colored',
                conditions: ['sidebar', 'wide'],
                transition: { duration: 200, styleProperties: [{ name: 'color', value: 'red' }] },
              },
            ],
          },
        ],
      },
      { reducedMotionPolicy: 'ignore' },
    );

    expect(css).toContain(
      '@container ((min-width: 300px)) {\n@container sidebar (max-width: 200px) {\n[data-interact-key="card"] > :first-child {\n  --trns-0: color 200ms ease;\n}\n}\n}',
    );
  });

  it('queries the same named container in a single rule', () => {
    const css = generate(
      {
        conditions: {
          narrow: { type: 'container', predicate: 'sidebar (max-width: 200px)' },
          themed: { type: 'container', predicate: 'sidebar not style(--theme: dark)' },
        },
        interactions: [
          {
            key: 'card',
            trigger: 'hover',
            effects: [
              {
                effectId: 'colored',
                conditions: ['narrow', 'themed'],
                transition: { duration: 200, styleProperties: [{ name: 'color', value: 'red' }] },
              },
            ],
          },
        ],
      },
      { reducedMotionPolicy: 'ignore' },
    );

    expect(css).toContain(
      '@container sidebar ((max-width: 200px)) and (not style(--theme: dark)) {\n[data-interact-key="card"] > :first-child {\n  --trns-0: color 200ms ease;\n}\n}',
    );
    expect(css.match(/@container/g)).toHaveLength(2);
  });

  it('wraps the view timeline of a viewProgress source in the interaction container query', () => {
    const { cssRules } = _generate({
      conditions: { wide: { type: 'container', predicate: '(min-width: 300px)' } },
      interactions: [
        {
          key: 'section',
          trigger: 'viewProgress',
          conditions: ['wide'],
          effects: [
            {
              effectId: 'fade',
              keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
            },
          ],
        },
      ],
    });

    expect(cssRules[0]).toMatchObject({
      key: 'section',
      containers: { '': '((min-width: 300px))' },
      declarations: [{ name: '--vw-tmln-0', value: '--trigger-0' }],
    });
    expect(cssRules.slice(1).every(({ containers }) => !containers)).toBe(true);
  });
});
