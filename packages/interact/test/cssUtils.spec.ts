import { describe, expect, it, vi } from 'vitest';
import {
  keyframePropertyToCSS,
  interpolateKeyframesOffsets,
  keyframeObjectToKeyframeCSS,
  keyframesToCSS,
  CSSRuleToString,
  buildListsRule,
  buildSequenceListsRule,
  buildAtPropertyRules,
  buildAnimationTriggerListsRule,
  buildScrollStateSetupRules,
  getCustomPropName,
  getScrollerId,
} from '../src/core/cssUtils';
import type { ListSlots, ScrollStateHost } from '../src/core/cssUtils';
import type { CSSRuleData } from '../src/types/css';
import { getContainerPredicates } from '../src/utils';

describe('keyframePropertyToCSS', () => {
  it('should convert cssFloat to float', () => {
    expect(keyframePropertyToCSS('cssFloat')).toBe('float');
  });

  it('should convert easing to animation-timing-function', () => {
    expect(keyframePropertyToCSS('easing')).toBe('animation-timing-function');
  });

  it('should convert cssOffset to offset', () => {
    expect(keyframePropertyToCSS('cssOffset')).toBe('offset');
  });

  it('should convert composite to animation-composition', () => {
    expect(keyframePropertyToCSS('composite')).toBe('animation-composition');
  });

  it('should convert camelCase to kebab-case', () => {
    expect(keyframePropertyToCSS('backgroundColor')).toBe('background-color');
    expect(keyframePropertyToCSS('borderTopWidth')).toBe('border-top-width');
    expect(keyframePropertyToCSS('marginLeft')).toBe('margin-left');
  });

  it('should leave lowercase properties unchanged', () => {
    expect(keyframePropertyToCSS('opacity')).toBe('opacity');
    expect(keyframePropertyToCSS('color')).toBe('color');
    expect(keyframePropertyToCSS('transform')).toBe('transform');
  });

  it('should leave kebab-case properties unchanged', () => {
    expect(keyframePropertyToCSS('background-color')).toBe('background-color');
    expect(keyframePropertyToCSS('-webkit-text-stroke')).toBe('-webkit-text-stroke');
  });

  it('should leave custom properties untouched', () => {
    expect(keyframePropertyToCSS('--fooBar')).toBe('--fooBar');
    expect(keyframePropertyToCSS('--foo-bar')).toBe('--foo-bar');
  });

  it('should restore the leading dash of vendor-prefixed properties', () => {
    expect(keyframePropertyToCSS('webkitTextStroke')).toBe('-webkit-text-stroke');
  });
});

describe('interpolateKeyframesOffsets', () => {
  it('should return empty array for empty input', () => {
    expect(interpolateKeyframesOffsets([])).toEqual([]);
  });

  it('should set keyframes with a single keyframe with offset  0 to 0', () => {
    const result = interpolateKeyframesOffsets([{ offset: 0, opacity: '0' }]);
    expect(result[0].offset).toBe(0);
  });

  it('should set keyframes with offset to the correct offset', () => {
    const result = interpolateKeyframesOffsets([
      { offset: 0.5, opacity: '0' },
      { offset: 0.75, opacity: '1' },
    ]);
    expect(result[0].offset).toBe(0.5);
    expect(result[1].offset).toBe(0.75);
  });

  it('should set first offset to 0 and last to 1 when missing', () => {
    const result = interpolateKeyframesOffsets([{ opacity: '0' }, { opacity: '1' }]);
    expect(result[0].offset).toBe(0);
    expect(result[1].offset).toBe(1);
  });

  it('should preserve existing offsets', () => {
    const result = interpolateKeyframesOffsets([
      { offset: 0.2, opacity: '0' },
      { offset: 0.8, opacity: '1' },
    ]);
    expect(result[0].offset).toBe(0.2);
    expect(result[1].offset).toBe(0.8);
  });

  it('should interpolate undefined offsets between defined ones', () => {
    const result = interpolateKeyframesOffsets([
      { offset: 0, opacity: '0' },
      { opacity: '0.5' },
      { offset: 1, opacity: '1' },
    ]);
    expect(result[0].offset).toBe(0);
    expect(result[1].offset).toBe(0.5);
    expect(result[2].offset).toBe(1);
  });

  it('should interpolate multiple undefined offsets evenly', () => {
    const result = interpolateKeyframesOffsets([
      { offset: 0, opacity: '0' },
      { opacity: '0.25' },
      { opacity: '0.5' },
      { opacity: '0.75' },
      { offset: 1, opacity: '1' },
    ]);
    expect(result[1].offset).toBeCloseTo(0.25);
    expect(result[2].offset).toBeCloseTo(0.5);
    expect(result[3].offset).toBeCloseTo(0.75);
  });

  it('should handle a single keyframe (first-wins: offset becomes 0)', () => {
    const result = interpolateKeyframesOffsets([{ opacity: '1' }]);
    expect(result).toHaveLength(1);
    expect(result[0].offset).toBe(1);
  });

  it('should return empty array and log error for decreasing offsets', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = interpolateKeyframesOffsets([
      { offset: 0.8, opacity: '0' },
      { offset: 0.2, opacity: '1' },
    ]);
    expect(result).toEqual([]);
    expect(spy).toHaveBeenCalledWith('Offsets must be monotonically non-decreasing');
    spy.mockRestore();
  });

  it('should return empty array and log error for offset > 1', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = interpolateKeyframesOffsets([
      { offset: 0, opacity: '0' },
      { offset: 1.5, opacity: '1' },
    ]);
    expect(result).toEqual([]);
    expect(spy).toHaveBeenCalledWith('Offsets must be in the range [0,1]');
    spy.mockRestore();
  });

  it('should not mutate the original keyframes', () => {
    const original = [{ opacity: '0' }, { opacity: '1' }];
    interpolateKeyframesOffsets(original);
    expect(original[0]).not.toHaveProperty('offset');
    expect(original[1]).not.toHaveProperty('offset');
  });
});

describe('keyframeObjectToKeyframeCSS', () => {
  it('should convert a keyframe object to a CSS block at the given percentage', () => {
    const result = keyframeObjectToKeyframeCSS({ opacity: '0', transform: 'scale(0.5)' }, 0);
    const expected1 = '0% {\n    opacity: 0;\n    transform: scale(0.5);\n  }';
    const expected2 = '0% {\n    transform: scale(0.5);\n    opacity: 0;\n  }';
    expect(result === expected1 || result === expected2).toBe(true);
  });

  it('should filter out the offset property', () => {
    const result = keyframeObjectToKeyframeCSS({ offset: 0, opacity: '1' }, 0);
    expect(result).not.toContain('offset');
  });

  it('should filter out undefined and null values', () => {
    const result = keyframeObjectToKeyframeCSS(
      { opacity: '1', transform: undefined, color: null },
      50,
    );
    const expected = '50% {\n    opacity: 1;\n  }';
    expect(result).toEqual(expected);
  });

  it('should convert camelCase properties to kebab-case', () => {
    const result = keyframeObjectToKeyframeCSS({ backgroundColor: 'red' }, 100);
    expect(result).toContain('background-color: red;');
  });
});

describe('keyframesToCSS', () => {
  it('should generate a full @keyframes block', () => {
    const result = keyframesToCSS('fadeIn', [
      { offset: 0, opacity: '0' },
      { offset: 1, opacity: '1' },
    ]);
    const expected =
      '@keyframes fadeIn {\n  0% {\n    opacity: 0;\n  }\n  100% {\n    opacity: 1;\n  }\n}';
    expect(result).toEqual(expected);
  });

  it('should return empty string for empty keyframes', () => {
    expect(keyframesToCSS('empty', [])).toBe('');
  });

  it('should return empty string when interpolation fails', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = keyframesToCSS('bad', [
      { offset: 0.8, opacity: '0' },
      { offset: 0.2, opacity: '1' },
    ]);
    expect(result).toBe('');
    spy.mockRestore();
  });

  it('should interpolate offsets and convert to percentages', () => {
    const result = keyframesToCSS('slide', [
      { transform: 'translateX(-100px)' },
      { transform: 'translateX(0)' },
    ]);
    expect(result).toContain('0% {');
    expect(result).toContain('100% {');
  });
});

describe('CSSRuleToString', () => {
  it('should generate a simple rule with key and declarations', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      declarations: [{ name: 'opacity', value: '0' }],
    };
    const result = CSSRuleToString(rule);
    const expected = '[data-interact-key="my-el"] {\n  opacity: 0;\n}';
    expect(result).toEqual(expected);
  });

  it('should return empty string when declarations are empty', () => {
    const rule: CSSRuleData = { key: 'my-el', declarations: [] };
    expect(CSSRuleToString(rule)).toBe('');
  });

  it('should append childSelector', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      childSelector: '.inner',
      declarations: [{ name: 'color', value: 'red' }],
    };
    const expected = '[data-interact-key="my-el"] .inner {\n  color: red;\n}';
    expect(CSSRuleToString(rule)).toEqual(expected);
  });

  it('should serialize important declarations when flagged', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      selectorSuffix: ':not([data-interact-enter])',
      declarations: [
        { name: 'visibility', value: 'hidden', important: true },
        { name: 'transform', value: 'none', important: true },
      ],
    };
    const expected =
      '[data-interact-key="my-el"]:not([data-interact-enter]) {\n  visibility: hidden !important;\n  transform: none !important;\n}';
    expect(CSSRuleToString(rule)).toEqual(expected);
  });

  it('should add selectorSuffix when provided', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      selectorSuffix: ':not([data-interact-enter="done"])',
      declarations: [{ name: 'opacity', value: '0' }],
    };
    const expected =
      '[data-interact-key="my-el"]:not([data-interact-enter="done"]) {\n  opacity: 0;\n}';
    expect(CSSRuleToString(rule)).toEqual(expected);
  });

  it('should add state selectors when states are provided', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      states: ['active'],
      declarations: [{ name: 'opacity', value: '1' }],
    };
    const expected =
      '[data-interact-key="my-el"]:is(:state(active), :--active, [data-interact-effect~="active"]) {\n  opacity: 1;\n}';
    expect(CSSRuleToString(rule)).toEqual(expected);
  });

  it('should apply selectorCondition', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      selectorCondition: ':is(.visible)',
      declarations: [{ name: 'opacity', value: '1' }],
    };
    const expected = '[data-interact-key="my-el"]:is(.visible) {\n  opacity: 1;\n}';
    expect(CSSRuleToString(rule)).toEqual(expected);
  });

  it('should wrap in @media when media is provided', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      media: '(min-width: 768px)',
      declarations: [{ name: 'display', value: 'block' }],
    };
    const expected =
      '@media (min-width: 768px) {\n[data-interact-key="my-el"] {\n  display: block;\n}\n}';
    expect(CSSRuleToString(rule)).toEqual(expected);
  });

  it('should combine all options together', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      childSelector: '.child',
      selectorSuffix: ':not([data-interact-enter="done"])',
      states: ['hover'],
      media: '(min-width: 1024px)',
      declarations: [
        { name: 'opacity', value: '1' },
        { name: 'color', value: 'blue' },
      ],
    };
    const expected =
      '@media (min-width: 1024px) {\n[data-interact-key="my-el"]:is(:state(hover), :--hover, [data-interact-effect~="hover"]) .child:not([data-interact-enter="done"]) {\n  opacity: 1;\n  color: blue;\n}\n}';
    expect(CSSRuleToString(rule)).toEqual(expected);
  });

  it('should use an explicit selector instead of the key', () => {
    const rule: CSSRuleData = { selector: ':root', declarations: [{ name: '--x', value: 1 }] };
    expect(CSSRuleToString(rule)).toBe(':root {\n  --x: 1;\n}');
  });

  it('should nest containers with the first one outermost', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      containers: ['(min-width: 300px)', '--intrct-root style(--x: 1)'],
      declarations: [{ name: 'opacity', value: '1' }],
    };
    expect(CSSRuleToString(rule)).toBe(
      '@container (min-width: 300px) {\n@container --intrct-root style(--x: 1) {\n[data-interact-key="my-el"] {\n  opacity: 1;\n}\n}\n}',
    );
  });

  it('should wrap containers in @media and both in @supports', () => {
    const rule: CSSRuleData = {
      key: 'my-el',
      containers: ['(min-width: 300px)'],
      media: '(prefers-reduced-motion: reduce)',
      supports: '(animation-trigger: --x play)',
      declarations: [{ name: 'opacity', value: '1' }],
    };
    expect(CSSRuleToString(rule)).toBe(
      '@supports (animation-trigger: --x play) {\n@media (prefers-reduced-motion: reduce) {\n@container (min-width: 300px) {\n[data-interact-key="my-el"] {\n  opacity: 1;\n}\n}\n}\n}',
    );
  });
});

describe('getCustomPropName', () => {
  it('should compress property names by stripping vowels', () => {
    expect(getCustomPropName('animation', 0)).toBe('--anm-0');
    expect(getCustomPropName('animation-composition', 0)).toBe('--anm-cmps-0');
    expect(getCustomPropName('animation-timeline', 0)).toBe('--anm-tmln-0');
    expect(getCustomPropName('animation-range', 0)).toBe('--anm-rng-0');
    expect(getCustomPropName('transition', 0)).toBe('--trns-0');
  });

  it('should append the index', () => {
    expect(getCustomPropName('animation', 3)).toBe('--anm-3');
  });

  it('should mark slot names when isSlot is true', () => {
    expect(getCustomPropName('animation', 2, true)).toBe('--anm-slot-2');
    expect(getCustomPropName('transition', 0, true)).toBe('--trns-slot-0');
  });
});

describe('buildAtPropertyRules', () => {
  it('should declare one @property per list property with its fallback as initial-value', () => {
    const rules = buildAtPropertyRules(1, 1, 0, 0);

    expect(rules).toEqual([
      '@property --anm-0 { syntax: "*"; inherits: false; initial-value: none; }',
      '@property --anm-cmps-0 { syntax: "*"; inherits: false; initial-value: replace; }',
      '@property --anm-tmln-0 { syntax: "*"; inherits: false; initial-value: auto; }',
      '@property --anm-rng-0 { syntax: "*"; inherits: false; initial-value: normal; }',
      '@property --trns-0 { syntax: "*"; inherits: false; initial-value: _; }',
    ]);
  });

  it('should declare one @property per index', () => {
    const rules = buildAtPropertyRules(2, 0, 0, 0);

    expect(rules.filter((rule) => rule.startsWith('@property --anm-'))).toHaveLength(8);
    expect(rules).toContain(
      '@property --anm-1 { syntax: "*"; inherits: false; initial-value: none; }',
    );
  });

  it('should declare slot properties alongside the non-slot ones', () => {
    const rules = buildAtPropertyRules(1, 0, 2, 0);

    expect(rules).toContain(
      '@property --anm-slot-0 { syntax: "*"; inherits: false; initial-value: none; }',
    );
    expect(rules).toContain(
      '@property --anm-slot-1 { syntax: "*"; inherits: false; initial-value: none; }',
    );
    expect(rules).toContain(
      '@property --anm-cmps-slot-1 { syntax: "*"; inherits: false; initial-value: replace; }',
    );
  });

  it('should use the transition lengths for the transition property', () => {
    const rules = buildAtPropertyRules(0, 2, 0, 1);

    expect(rules.filter((rule) => rule.startsWith('@property --trns-'))).toEqual([
      '@property --trns-0 { syntax: "*"; inherits: false; initial-value: _; }',
      '@property --trns-1 { syntax: "*"; inherits: false; initial-value: _; }',
      '@property --trns-slot-0 { syntax: "*"; inherits: false; initial-value: _; }',
    ]);
  });

  it('should declare the view-timeline list entries', () => {
    expect(buildAtPropertyRules(0, 0, 0, 0, 1)).toEqual([
      '@property --vw-tmln-0 { syntax: "*"; inherits: false; initial-value: none; }',
    ]);
  });

  it('should return no rules when all lengths are zero', () => {
    expect(buildAtPropertyRules(0, 0, 0, 0)).toEqual([]);
  });

  it('should declare the animation-trigger list entries only when there are triggers', () => {
    const trigger = (rule: string) => rule.includes('--anm-trggr');

    expect(buildAtPropertyRules(2, 0, 1, 0).filter(trigger)).toEqual([]);
    expect(buildAtPropertyRules(2, 0, 1, 0, 0, undefined, true).filter(trigger)).toEqual([
      '@property --anm-trggr-0 { syntax: "*"; inherits: false; initial-value: none; }',
      '@property --anm-trggr-1 { syntax: "*"; inherits: false; initial-value: none; }',
    ]);
  });

  it('should declare the animation-trigger lists of the configs before it', () => {
    expect(
      buildAtPropertyRules(1, 0, 0, 0, 0, 1, true).filter((rule) => rule.includes('--anm-trggr')),
    ).toEqual([
      '@property --anm-trggr-c1-0 { syntax: "*"; inherits: false; initial-value: none; }',
      '@property --anm-trggr-c0 { syntax: "*"; inherits: false; initial-value: none; }',
      '@property --anm-trggr-c1 { syntax: "*"; inherits: false; initial-value: none; }',
    ]);
  });
});

describe('buildAnimationTriggerListsRule', () => {
  it('should assign animation-trigger from its list entries under @supports', () => {
    expect(buildAnimationTriggerListsRule([{ key: 'a', childSelector: '> :first-child' }], 2)).toBe(
      [
        '@supports (animation-trigger: --x play) {',
        '[data-interact-key="a"] > :first-child {',
        '  animation-trigger: var(--anm-trggr-0), var(--anm-trggr-1);',
        '}',
        '}',
      ].join('\n'),
    );
  });

  it('should concatenate the lists of the configs before it', () => {
    const rule = buildAnimationTriggerListsRule([{ key: 'a' }], 1, 1);

    expect(rule).toContain('--anm-trggr-c1: var(--anm-trggr-c1-0);');
    expect(rule).toContain('animation-trigger: var(--anm-trggr-c0), var(--anm-trggr-c1);');
  });

  it('should return an empty string without targets or animations', () => {
    expect(buildAnimationTriggerListsRule([], 1)).toBe('');
    expect(buildAnimationTriggerListsRule([{ key: 'a' }], 0)).toBe('');
  });
});

describe('buildScrollStateSetupRules', () => {
  const range = (offset: string) =>
    `calc(${offset} + 0.1px) max(calc(${offset} + 1px), calc(100% + 1px))`;
  const rootHost = (overrides: Partial<ScrollStateHost> = {}): ScrollStateHost => ({
    id: 'root',
    selector: ':root',
    containerName: '--intrct-root',
    ownsContainer: true,
    usesScrolled: false,
    used: true,
    ...overrides,
  });
  const root = rootHost();
  const threshold = (index: number, offset: string, host = root) => ({
    host,
    propName: `--intrct-scrl-${index}`,
    keyframesName: `intrct-scrl-${index}`,
    axisCss: 'block',
    rangeCss: range(offset),
  });

  it('should return nothing when the config has no scroll-state CSS', () => {
    expect(buildScrollStateSetupRules({ hosts: [], thresholds: [], triggers: [] })).toEqual({
      atProperty: [],
      rules: [],
    });
    expect(
      buildScrollStateSetupRules({
        hosts: [rootHost({ used: false })],
        thresholds: [],
        triggers: [],
      }),
    ).toEqual({ atProperty: [], rules: [] });
  });

  it('should mark the root as the generated scroll-state container', () => {
    const { rules } = buildScrollStateSetupRules({
      hosts: [rootHost({ usesScrolled: true })],
      thresholds: [],
      triggers: [],
    });

    expect(rules).toEqual([
      ':root {\n  --intrct-scrl-gen: 1;\n  container-name: --intrct-root;\n}',
      '@supports (container-type: scroll-state) {\n:root {\n  container-type: scroll-state;\n}\n}',
    ]);
  });

  it('should animate the thresholds on the root scroll timeline', () => {
    const { atProperty, rules } = buildScrollStateSetupRules({
      hosts: [root],
      thresholds: [threshold(0, '80px'), threshold(1, '10vh')],
      triggers: [],
    });

    expect(atProperty).toEqual([
      '@property --intrct-scrl-0 { syntax: "<integer>"; inherits: false; initial-value: 0; }',
      '@property --intrct-scrl-1 { syntax: "<integer>"; inherits: false; initial-value: 0; }',
    ]);
    expect(rules).toContain(
      '@keyframes intrct-scrl-0 {\n  0%, 100% {\n    --intrct-scrl-0: 1;\n  }\n}',
    );
    expect(rules).toContain(
      [
        '@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%)) {',
        ':root {',
        '  animation: intrct-scrl-0 auto linear, intrct-scrl-1 auto linear;',
        '  animation-timeline: scroll(root block), scroll(root block);',
        `  animation-range: ${range('80px')}, ${range('10vh')};`,
        '}',
        '}',
      ].join('\n'),
    );
    expect(rules.join('\n')).not.toContain('container-type');
  });

  it('should define the timeline triggers on the root', () => {
    const { rules } = buildScrollStateSetupRules({
      hosts: [root],
      thresholds: [],
      triggers: [
        { host: root, name: '--intrct-trgr-0', axisCss: 'block', rangeCss: range('80px') },
        { host: root, name: '--intrct-trgr-1', axisCss: 'inline', rangeCss: range('0px') },
      ],
    });

    expect(rules).toContain(
      `@supports ((animation-trigger: --x play) and (animation-timeline: scroll()) and (animation-range: 0% 100%)) {\n:root {\n  timeline-trigger: --intrct-trgr-0 scroll(root block) ${range('80px')}, --intrct-trgr-1 scroll(root inline) ${range('0px')};\n}\n}`,
    );
    expect(rules.join('\n')).not.toContain('container-type');
    expect(rules.join('\n')).not.toContain('container-name');
  });

  it('should concatenate the lists of the configs before it, with placeholders for unset ones', () => {
    const host = rootHost({ usesScrolled: true });
    const { rules } = buildScrollStateSetupRules({
      hosts: [host],
      thresholds: [{ ...threshold(0, '80px', host), keyframesName: 'intrct-scrl-c1-0' }],
      triggers: [
        { host, name: '--intrct-trgr-c1-0', axisCss: 'block', rangeCss: range('80px') },
        { host, name: '--intrct-trgr-c1-1', axisCss: 'block', rangeCss: range('120px') },
      ],
      configIndex: 1,
    });
    const css = rules.join('\n');

    expect(css).toContain('--intrct-scrl-gen-c1: 1;');
    expect(css).toContain('--intrct-anm-c1: intrct-scrl-c1-0 auto linear;');
    expect(css).toContain('animation: var(--intrct-anm-c0, none), var(--intrct-anm-c1, none);');
    expect(css).toContain(
      'animation-timeline: var(--intrct-tmln-c0, auto), var(--intrct-tmln-c1, auto);',
    );
    expect(css).toContain(
      'animation-range: var(--intrct-rng-c0, normal), var(--intrct-rng-c1, normal);',
    );
    expect(css).toContain(
      `--tmln-trgr-root-c1: --intrct-trgr-c1-0 scroll(root block) ${range('80px')}, --intrct-trgr-c1-1 scroll(root block) ${range('120px')};`,
    );
    expect(css).toContain(
      'timeline-trigger: var(--tmln-trgr-root-c0, --_ scroll()), var(--tmln-trgr-root-c1, --_ scroll());',
    );
  });

  describe('scrollers other than the root', () => {
    const scroller = (overrides: Partial<ScrollStateHost> = {}): ScrollStateHost => ({
      id: 'sabc',
      selector: '#main',
      containerName: '--intrct-scrlr-sabc',
      ownsContainer: true,
      usesScrolled: false,
      used: true,
      ...overrides,
    });

    it('should set the container, thresholds and triggers on the scroller by its own scroll timeline', () => {
      const host = scroller({ usesScrolled: true });
      const { rules } = buildScrollStateSetupRules({
        hosts: [host],
        thresholds: [threshold(0, '80px', host)],
        triggers: [{ host, name: '--intrct-trgr-0', axisCss: 'block', rangeCss: range('80px') }],
      });

      expect(rules).toEqual([
        '@keyframes intrct-scrl-0 {\n  0%, 100% {\n    --intrct-scrl-0: 1;\n  }\n}',
        ':root {\n  --intrct-scrl-gen: 1;\n}',
        '#main {\n  container-name: --intrct-scrlr-sabc;\n}',
        '@supports (container-type: scroll-state) {\n#main {\n  container-type: scroll-state;\n}\n}',
        [
          '@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%)) {',
          '#main {',
          '  animation: intrct-scrl-0 auto linear;',
          '  animation-timeline: scroll(self block);',
          `  animation-range: ${range('80px')};`,
          '}',
          '}',
        ].join('\n'),
        `@supports ((animation-trigger: --x play) and (animation-timeline: scroll()) and (animation-range: 0% 100%)) {\n#main {\n  timeline-trigger: --intrct-trgr-0 scroll(self block) ${range('80px')};\n}\n}`,
      ]);
    });

    it("should leave the container of a scroller of animations alone, since they don't query it", () => {
      const host = scroller();
      const { rules } = buildScrollStateSetupRules({
        hosts: [host],
        thresholds: [],
        triggers: [{ host, name: '--intrct-trgr-0', axisCss: 'block', rangeCss: range('80px') }],
      });
      const css = rules.join('\n');

      expect(css).not.toContain('container-name');
      expect(css).not.toContain('container-type');
      expect(css).toContain('timeline-trigger: --intrct-trgr-0 scroll(self block)');
    });

    it('should leave the container of a named scroller to the page', () => {
      const host = scroller({ containerName: 'main', ownsContainer: false, usesScrolled: true });
      const { rules } = buildScrollStateSetupRules({
        hosts: [host],
        thresholds: [threshold(0, '80px', host)],
        triggers: [],
      });
      const css = rules.join('\n');

      expect(css).not.toContain('container-name');
      expect(css).not.toContain('container-type');
      expect(css).toContain('animation-timeline: scroll(self block);');
    });

    it('should only mark the generated CSS for a container without a selector', () => {
      const { rules } = buildScrollStateSetupRules({
        hosts: [scroller({ selector: undefined, containerName: 'main', ownsContainer: false })],
        thresholds: [],
        triggers: [],
      });

      expect(rules).toEqual([':root {\n  --intrct-scrl-gen: 1;\n}']);
    });

    it('should keep the root first and name each scroller its own lists', () => {
      const host = scroller();
      const { rules } = buildScrollStateSetupRules({
        hosts: [host, root],
        thresholds: [threshold(0, '80px', host), threshold(1, '80px')],
        triggers: [],
        configIndex: 1,
      });
      const css = rules.join('\n');

      expect(rules[2]).toBe(
        ':root {\n  --intrct-scrl-gen-c1: 1;\n  container-name: --intrct-root;\n}',
      );
      expect(css.indexOf(':root {\n  --intrct-anm-c1')).toBeLessThan(
        css.indexOf('#main {\n  --intrct-anm-sabc-c1'),
      );
      expect(css).toContain(
        'animation: var(--intrct-anm-sabc-c0, none), var(--intrct-anm-sabc-c1, none);',
      );
    });
  });
});

describe('getScrollerId', () => {
  it('should be stable and differ between selectors', () => {
    expect(getScrollerId('#main')).toBe(getScrollerId('#main'));
    expect(getScrollerId('#main')).not.toBe(getScrollerId('#side'));
    expect(getScrollerId('#main')).toMatch(/^s[0-9a-z]+$/);
  });
});

describe('buildListsRule', () => {
  it('should build one rule assigning each list property from its custom properties', () => {
    const rule = buildListsRule([{ key: 'my-el' }], 2, 1);

    expect(rule).toBe(
      [
        '[data-interact-key="my-el"] {',
        '  animation: var(--anm-0), var(--anm-1);',
        '  animation-composition: var(--anm-cmps-0), var(--anm-cmps-1);',
        '  animation-timeline: var(--anm-tmln-0), var(--anm-tmln-1);',
        '  animation-range: var(--anm-rng-0), var(--anm-rng-1);',
        '  transition: var(--trns-0);',
        '}',
      ].join('\n'),
    );
  });

  it('should append childSelector to the target selector', () => {
    const rule = buildListsRule([{ key: 'my-el', childSelector: '> :first-child' }], 1, 0);

    expect(rule).toContain('[data-interact-key="my-el"] > :first-child {');
  });

  it('should join all targets into a single selector list', () => {
    const rule = buildListsRule(
      [{ key: 'a', childSelector: '> :first-child' }, { key: 'b' }],
      1,
      0,
    );

    expect(rule).toContain('[data-interact-key="a"] > :first-child, [data-interact-key="b"] {');
  });

  it('should omit animation properties when there are no animations', () => {
    const rule = buildListsRule([{ key: 'my-el' }], 0, 1);

    expect(rule).not.toContain('animation');
    expect(rule).toContain('transition: var(--trns-0);');
  });

  it('should omit the transition property when there are no transitions', () => {
    const rule = buildListsRule([{ key: 'my-el' }], 1, 0);

    expect(rule).not.toContain('transition');
    expect(rule).toContain('animation: var(--anm-0);');
  });

  it('should list the view timelines', () => {
    const rule = buildListsRule([{ key: 'my-el' }], 0, 0, 2);

    expect(rule).toContain('view-timeline: var(--vw-tmln-0), var(--vw-tmln-1);');
    expect(rule).not.toContain('animation');
  });

  it('should return an empty string when there are no targets', () => {
    expect(buildListsRule([], 2, 1)).toBe('');
  });

  it('should return an empty string when there are no list properties', () => {
    expect(buildListsRule([{ key: 'my-el' }], 0, 0)).toBe('');
  });
});

describe('buildSequenceListsRule', () => {
  const target = ({
    key = 'my-el',
    childSelector,
    animation,
    transition,
  }: {
    key?: string;
    childSelector?: string;
    animation?: Partial<ListSlots>;
    transition?: Partial<ListSlots>;
  } = {}) => ({
    key,
    childSelector,
    animation: { listIndex: 0, slotCursor: 0, slotsInSequence: 0, ...animation },
    transition: { listIndex: 0, slotCursor: 0, slotsInSequence: 0, ...transition },
    timeline: { listIndex: 0, slotCursor: 0, slotsInSequence: 0 },
  });

  it('should assign the interaction custom property from the sequence slot properties', () => {
    const rule = buildSequenceListsRule(target({ animation: { slotsInSequence: 2 } }))!;

    expect(rule.key).toBe('my-el');
    expect(rule.declarations).toEqual([
      { name: '--anm-0', value: 'var(--anm-slot-0), var(--anm-slot-1)' },
      { name: '--anm-cmps-0', value: 'var(--anm-cmps-slot-0), var(--anm-cmps-slot-1)' },
      { name: '--anm-tmln-0', value: 'var(--anm-tmln-slot-0), var(--anm-tmln-slot-1)' },
      { name: '--anm-rng-0', value: 'var(--anm-rng-slot-0), var(--anm-rng-slot-1)' },
    ]);
  });

  it('should offset the slot names by the slot index', () => {
    const rule = buildSequenceListsRule(
      target({ animation: { slotsInSequence: 2, listIndex: 1, slotCursor: 3 } }),
    )!;

    expect(rule.declarations[0]).toEqual({
      name: '--anm-1',
      value: 'var(--anm-slot-3), var(--anm-slot-4)',
    });
  });

  it('should include childSelector when present', () => {
    const rule = buildSequenceListsRule(
      target({ childSelector: '.target', animation: { slotsInSequence: 1 } }),
    )!;

    expect(rule.childSelector).toBe('.target');
  });

  it('should omit animation properties when there are no animations', () => {
    const rule = buildSequenceListsRule(target({ transition: { slotsInSequence: 1 } }))!;

    expect(rule.declarations).toEqual([{ name: '--trns-0', value: 'var(--trns-slot-0)' }]);
  });

  it('should offset transition slots independently of animation slots', () => {
    const rule = buildSequenceListsRule(
      target({
        animation: { slotsInSequence: 1, listIndex: 2, slotCursor: 4 },
        transition: { slotsInSequence: 2, listIndex: 1, slotCursor: 3 },
      }),
    )!;

    expect(rule.declarations[0]).toEqual({ name: '--anm-2', value: 'var(--anm-slot-4)' });
    expect(rule.declarations[4]).toEqual({
      name: '--trns-1',
      value: 'var(--trns-slot-3), var(--trns-slot-4)',
    });
  });

  it('should return null when there are no list properties', () => {
    expect(buildSequenceListsRule(target())).toBeNull();
  });

  it('should add media condition when conditions with media type are provided', () => {
    const rule = buildSequenceListsRule(
      target({ animation: { slotsInSequence: 1 } }),
      ['desktop'],
      {
        desktop: { type: 'media' as const, predicate: 'min-width: 1024px' },
      },
    )!;

    expect(rule.media).toBe('(min-width: 1024px)');
    expect(rule.selectorCondition).toBeFalsy();
  });

  it('should add selectorCondition when conditions with selector type are provided', () => {
    const rule = buildSequenceListsRule(
      target({ animation: { slotsInSequence: 1 } }),
      ['visible'],
      {
        visible: { type: 'selector' as const, predicate: '.is-visible' },
      },
    )!;

    expect(rule.selectorCondition).toBe(':is(.is-visible)');
    expect(rule.media).toBeFalsy();
  });

  it('should add containers when conditions with container type are provided', () => {
    const rule = buildSequenceListsRule(
      target({ animation: { slotsInSequence: 1 } }),
      ['wide', 'sidebar'],
      {
        wide: { type: 'container' as const, predicate: 'min-width: 300px' },
        sidebar: { type: 'container' as const, predicate: 'sidebar (min-width: 200px)' },
      },
    )!;

    expect(rule.containers).toEqual(['(min-width: 300px)', 'sidebar (min-width: 200px)']);
  });

  it('should have no media or selectorCondition when no conditions are given', () => {
    const rule = buildSequenceListsRule(target({ animation: { slotsInSequence: 1 } }))!;

    expect(rule.media).toBeUndefined();
    expect(rule.selectorCondition).toBeUndefined();
  });
});

describe('getContainerPredicates', () => {
  it('should return empty array when conditionNames is undefined or empty', () => {
    expect(getContainerPredicates(undefined, {})).toEqual([]);
    expect(getContainerPredicates([], {})).toEqual([]);
  });

  it('should filter to container conditions with non-empty predicates', () => {
    const conditions = {
      media: { type: 'media' as const, predicate: '(min-width: 768px)' },
      selector: { type: 'selector' as const, predicate: '.active' },
      empty: { type: 'container' as const, predicate: '   ' },
      card: { type: 'container' as const, predicate: '(min-width: 350px)' },
    };

    expect(
      getContainerPredicates(['media', 'selector', 'empty', 'missing', 'card'], conditions),
    ).toEqual(['(min-width: 350px)']);
  });

  it('should preserve predicates containing "(" and wrap bare declarations in parentheses', () => {
    const conditions = {
      bare: { type: 'container' as const, predicate: 'min-width: 350px' },
      parens: { type: 'container' as const, predicate: '(min-width: 350px)' },
      named: { type: 'container' as const, predicate: 'sidebar (min-width: 350px)' },
      style: { type: 'container' as const, predicate: 'style(--x: 1)' },
    };

    expect(getContainerPredicates(['bare', 'parens', 'named', 'style'], conditions)).toEqual([
      '(min-width: 350px)',
      '(min-width: 350px)',
      'sidebar (min-width: 350px)',
      'style(--x: 1)',
    ]);
  });
});
