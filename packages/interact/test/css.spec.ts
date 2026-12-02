import { describe, expect, it, vi } from 'vitest';
import { registerEffects } from '@wix/motion';
import { getKeyframeSlots } from '../src/core/css';
import { Interact } from '../src/core/Interact';
import { generate, _generate, DEFAULT_INITIAL } from '../src/core/css';
import { getScrollerId } from '../src/core/cssUtils';
import type { InteractConfig, CSSRuleData, Interaction } from '../src/types';

describe('css.generate', () => {
  describe('filtering logic', () => {
    it('should generate CSS for viewEnter trigger with type once', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'my-element',
            trigger: 'viewEnter',
            effects: [{ effectId: 'fadeIn', triggerType: 'once', namedEffect: { type: 'fadeIn' } }],
          },
        ],
      };

      const result = generate(config);

      expect(result).toContain('[data-interact-key="my-element"]');
      expect(result).toContain('visibility: hidden');
    });

    it('should generate CSS for viewEnter trigger with no type (defaults to once)', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'my-element',
            trigger: 'viewEnter',
            effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
          },
        ],
      };

      const result = generate(config);

      expect(result).toContain('[data-interact-key="my-element"]');
      expect(result).toContain('visibility: hidden');
    });

    it('should NOT generate CSS for viewEnter with type repeat', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'my-element',
            trigger: 'viewEnter',
            effects: [
              { effectId: 'fadeIn', triggerType: 'repeat', namedEffect: { type: 'fadeIn' } },
            ],
          },
        ],
      };

      const result = generate(config);

      expect(result).not.toContain('visibility: hidden');
    });

    it('should NOT generate CSS for viewEnter with type state', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'my-element',
            trigger: 'viewEnter',
            effects: [
              { effectId: 'fadeIn', triggerType: 'state', namedEffect: { type: 'fadeIn' } },
            ],
          },
        ],
      };

      const result = generate(config);

      expect(result).not.toContain('visibility: hidden');
    });

    it('should NOT generate CSS for non-viewEnter triggers', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'my-element',
            trigger: 'click',
            effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
          },
          {
            key: 'my-element-2',
            trigger: 'hover',
            effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
          },
        ],
      };

      const result = generate(config);

      expect(result).not.toContain('visibility: hidden');
    });
  });

  describe('target equals source matching', () => {
    describe('key matching', () => {
      it('should generate CSS when effect has no key (inherits from interaction)', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
            },
          ],
        };

        const result = generate(config);

        expect(result).toContain('[data-interact-key="my-element"]');
      });

      it('should generate CSS when effect key matches interaction key', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              effects: [{ key: 'my-element', effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
            },
          ],
        };

        const result = generate(config);

        expect(result).toContain('[data-interact-key="my-element"]');
      });

      it('should NOT generate CSS when effect key differs from interaction key', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'source-element',
              trigger: 'viewEnter',
              effects: [
                { key: 'target-element', effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } },
              ],
            },
          ],
        };

        const result = generate(config);

        expect(result).not.toContain('visibility: hidden');
      });
    });

    describe('selector matching', () => {
      it('should generate CSS when both have no selector', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
            },
          ],
        };

        const result = generate(config);

        expect(result).toContain('[data-interact-key="my-element"]');
      });

      it('should generate CSS when effect selector matches interaction selector', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              selector: '.inner',
              effects: [
                { selector: '.inner', effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } },
              ],
            },
          ],
        };

        const result = generate(config);

        expect(result).toContain('[data-interact-key="my-element"] .inner');
      });

      it('should NOT generate CSS when effect selector differs from interaction selector', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              selector: '.source-inner',
              effects: [
                { selector: '.target-inner', effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } },
              ],
            },
          ],
        };

        const result = generate(config);

        expect(result).not.toContain('visibility: hidden');
      });

      it('should NOT generate CSS when interaction has selector but effect does not', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              selector: '.inner',
              effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
            },
          ],
        };

        const result = generate(config);

        expect(result).not.toContain('visibility: hidden');
      });
    });

    describe('listContainer matching', () => {
      it('should generate CSS when both have no listContainer', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
            },
          ],
        };

        const result = generate(config);

        expect(result).toContain('[data-interact-key="my-element"]');
      });

      it('should generate CSS when effect listContainer matches interaction listContainer', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              listContainer: '.list',
              effects: [
                { listContainer: '.list', effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } },
              ],
            },
          ],
        };

        const result = generate(config);

        expect(result).toContain('[data-interact-key="my-element"] .list');
      });

      it('should NOT generate CSS when effect listContainer differs from interaction listContainer', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              listContainer: '.source-list',
              effects: [
                {
                  listContainer: '.target-list',
                  effectId: 'fadeIn',
                  namedEffect: { type: 'fadeIn' },
                },
              ],
            },
          ],
        };

        const result = generate(config);

        expect(result).not.toContain('visibility: hidden');
      });

      it('should generate CSS with listContainer and listItemSelector', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'my-element',
              trigger: 'viewEnter',
              listContainer: '.list',
              listItemSelector: 'li',
              effects: [
                {
                  listContainer: '.list',
                  listItemSelector: 'li',
                  effectId: 'fadeIn',
                  namedEffect: { type: 'fadeIn' },
                },
              ],
            },
          ],
        };

        const result = generate(config);
        expect(result).toContain('[data-interact-key="my-element"]');
        expect(result).toContain('.list');
      });

      it('should NOT generate CSS when effect listItemSelector differs from interaction listItemSelector', () => {
        const config: InteractConfig = {
          effects: {},
          interactions: [
            {
              key: 'gallery',
              trigger: 'viewEnter',
              listContainer: '.gallery-grid',
              listItemSelector: '.image',
              effects: [
                {
                  listContainer: '.gallery-grid',
                  listItemSelector: '.caption',
                  effectId: 'fadeIn',
                  namedEffect: { type: 'fadeIn' },
                },
              ],
            },
          ],
        };

        const result = generate(config);

        expect(result).not.toContain('visibility: hidden');
      });
    });
  });

  describe('multiple interactions/effects', () => {
    it('should generate CSS for multiple matching interactions', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'element-1',
            trigger: 'viewEnter',
            effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
          },
          {
            key: 'element-2',
            trigger: 'viewEnter',
            effects: [{ effectId: 'slideIn', namedEffect: { type: 'slideIn' } }],
          },
        ],
      };

      const result = generate(config);

      expect(result).toContain('[data-interact-key="element-1"]');
      expect(result).toContain('[data-interact-key="element-2"]');
    });

    it('should only generate CSS for matching effects, not all effects', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'my-element',
            trigger: 'viewEnter',
            effects: [
              { effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } },
              { key: 'other-element', effectId: 'slideIn', namedEffect: { type: 'slideIn' } },
            ],
          },
        ],
      };

      const result = generate(config);

      const matches = result.match(/visibility: hidden/g);
      expect(matches).toHaveLength(1);
    });
  });
});

const isAnimationProp = (name: string) => /^--anm-(slot-)?\d/.test(name);
const isCompositionProp = (name: string) => /^--anm-cmps-(slot-)?\d/.test(name);
const isTransitionProp = (name: string) => /^--trns-(slot-)?\d/.test(name);
const isTimelineProp = (name: string) => /^--anm-tmln-(slot-)?\d/.test(name);
const isViewTimelineProp = (name: string) => /^--vw-tmln-\d/.test(name);
const isRangeProp = (name: string) => /^--anm-rng-(slot-)?\d/.test(name);

function parseListsRule(listsRule: string) {
  const [, selector = '', body = ''] = listsRule.match(/^([^{]+)\{([\s\S]*)\}$/) || [];

  return {
    selectors: selector.trim().split(', ').filter(Boolean),
    declarations: body
      .split(';')
      .map((declaration) => declaration.trim())
      .filter(Boolean)
      .map((declaration) => ({
        name: declaration.slice(0, declaration.indexOf(':')).trim(),
        value: declaration.slice(declaration.indexOf(':') + 1).trim(),
      })),
  };
}

function findDecl(
  declarations: CSSRuleData['declarations'],
  predicate: (d: { name: string; value: string | number }) => boolean,
) {
  return declarations.find(predicate);
}

describe('css._generate', () => {
  describe('effectToCSS - namedEffect / keyframeEffect branch', () => {
    it('should produce separate initial rule with DEFAULT_INITIAL for viewEnter + once + keyframeEffect', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'viewEnter',
            effects: [
              {
                effectId: 'kf1',
                duration: 500,
                keyframeEffect: {
                  name: 'myAnim',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const initialRule = cssRules.find((r) => r.selectorSuffix === ':not([data-interact-enter])')!;
      expect(initialRule).toBeDefined();

      DEFAULT_INITIAL.forEach(({ name, value, important }) => {
        const decl = initialRule.declarations.find((d) => d.name === name);
        expect(decl, `expected DEFAULT_INITIAL declaration: ${name}`).toBeDefined();
        expect(decl!.value).toBe(value);
        expect(decl!.important).toBe(important);
      });

      const animationRule = cssRules.find(
        (r) => r.selectorSuffix === ':not([data-interact-enter="done"])',
      )!;
      const animDeclOnInitial = findDecl(animationRule.declarations, (d) =>
        isAnimationProp(d.name),
      );
      expect(animDeclOnInitial).toBeDefined();
      expect(animDeclOnInitial!.value).toContain('myAnim');
    });

    it('should inline animation declarations when initial is false (click trigger)', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 500,
                keyframeEffect: {
                  name: 'myAnim',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      expect(cssRules.every((r) => !r.selectorSuffix)).toBe(true);

      const effectRule = cssRules.find((r) => r.declarations.some((d) => isAnimationProp(d.name)))!;
      expect(effectRule).toBeDefined();
    });

    it('should not produce an initial rule for namedEffect with non-viewEnter trigger', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'hover',
            effects: [{ effectId: 'e1', duration: 300, namedEffect: { type: 'fadeIn' } }],
          },
        ],
      };

      const { cssRules } = _generate(config);

      expect(cssRules.every((r) => !r.selectorSuffix)).toBe(true);
    });
  });

  describe('effectToCSS - transition branch', () => {
    it('should set transition custom prop for a transition effect', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'trans1',
                transition: {
                  styleProperties: [{ name: 'opacity', value: '1' }],
                  duration: 500,
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const effectRule = cssRules.find(
        (r) => !r.states && r.declarations.some((d) => isTransitionProp(d.name)),
      )!;
      expect(effectRule).toBeDefined();

      const transDecl = findDecl(effectRule.declarations, (d) => isTransitionProp(d.name));
      expect(transDecl).toBeDefined();
      expect(String(transDecl!.value)).toContain('opacity');
      expect(String(transDecl!.value)).toContain('500ms');
    });

    it('should produce a state rule with direct declarations for transition', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'trans1',
                transition: {
                  styleProperties: [{ name: 'opacity', value: '1' }],
                  duration: 500,
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const stateRule = cssRules.find((r) => r.states?.includes('trans1'))!;
      expect(stateRule).toBeDefined();

      const opacityDecl = stateRule.declarations.find((d) => d.name === 'opacity');
      expect(opacityDecl).toBeDefined();
      expect(opacityDecl!.value).toBe('1');
    });

    it('should produce a state rule for transitionProperties (alternative syntax)', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'trans2',
                transitionProperties: [{ name: 'color', value: 'red', duration: 300 }],
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const stateRule = cssRules.find((r) => r.states?.includes('trans2'))!;
      expect(stateRule).toBeDefined();

      const colorDecl = stateRule.declarations.find((d) => d.name === 'color');
      expect(colorDecl).toBeDefined();
      expect(colorDecl!.value).toBe('red');
    });
  });

  describe('effectToCSS - viewProgress (scroll-driven) branch', () => {
    it('should set animation-timeline and animation-range custom props for viewProgress keyframeEffect', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'viewProgress',
            effects: [
              {
                effectId: 'scroll1',
                rangeStart: { name: 'entry', offset: { value: 0, unit: 'percentage' } },
                rangeEnd: { name: 'exit', offset: { value: 100, unit: 'percentage' } },
                keyframeEffect: {
                  name: 'parallax',
                  keyframes: [
                    { transform: 'translateY(50px)' },
                    { transform: 'translateY(-50px)' },
                  ],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const effectRule = cssRules.find((r) => r.declarations.some((d) => isAnimationProp(d.name)))!;
      expect(effectRule).toBeDefined();

      const timelineDecl = findDecl(effectRule.declarations, (d) => isTimelineProp(d.name));
      expect(timelineDecl).toBeDefined();
      expect(String(timelineDecl!.value)).toContain('--trigger-0');

      const rangeDecl = findDecl(effectRule.declarations, (d) => isRangeProp(d.name));
      expect(rangeDecl).toBeDefined();
      expect(String(rangeDecl!.value)).toContain('entry');
      expect(String(rangeDecl!.value)).toContain('exit');
    });

    it('should not produce an initial rule for viewProgress trigger', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'viewProgress',
            effects: [
              {
                effectId: 'scroll1',
                keyframeEffect: {
                  name: 'parallax',
                  keyframes: [
                    { transform: 'translateY(50px)' },
                    { transform: 'translateY(-50px)' },
                  ],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      expect(cssRules.every((r) => !r.selectorSuffix)).toBe(true);
    });

    it('should emit auto duration in animation shorthand for viewProgress (SSR-safe)', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'viewProgress',
            effects: [
              {
                effectId: 'scroll1',
                keyframeEffect: {
                  name: 'parallax',
                  keyframes: [
                    { transform: 'translateY(50px)' },
                    { transform: 'translateY(-50px)' },
                  ],
                },
              },
            ],
          },
        ],
      };

      const result = generate(config);

      expect(result).toContain('parallax auto');
      expect(result).not.toContain('99.99ms');
    });

    it('should include timeline and range in coordinated list when viewProgress and click target same element', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
          {
            key: 'el',
            trigger: 'viewProgress',
            effects: [
              {
                effectId: 'scroll1',
                rangeStart: { name: 'entry', offset: { value: 0, unit: 'percentage' } },
                rangeEnd: { name: 'exit', offset: { value: 100, unit: 'percentage' } },
                keyframeEffect: {
                  name: 'parallax',
                  keyframes: [
                    { transform: 'translateY(50px)' },
                    { transform: 'translateY(-50px)' },
                  ],
                },
              },
            ],
          },
        ],
      };

      const { listsRule } = _generate(config);
      const { declarations } = parseListsRule(listsRule);

      const timelineListDecl = declarations.find((d) => d.name === 'animation-timeline');
      expect(timelineListDecl).toBeDefined();
      expect(timelineListDecl!.value).toBe('var(--anm-tmln-0), var(--anm-tmln-1)');

      const rangeListDecl = declarations.find((d) => d.name === 'animation-range');
      expect(rangeListDecl).toBeDefined();
      expect(rangeListDecl!.value).toBe('var(--anm-rng-0), var(--anm-rng-1)');
    });

    it('should leave timeline and range at their @property defaults for non-viewProgress keyframeEffect', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules, atProperty } = _generate(config);

      const effectRule = cssRules.find((r) => r.declarations.some((d) => isAnimationProp(d.name)))!;

      expect(findDecl(effectRule.declarations, (d) => isTimelineProp(d.name))).toBeUndefined();
      expect(findDecl(effectRule.declarations, (d) => isRangeProp(d.name))).toBeUndefined();

      expect(atProperty).toContain(
        '@property --anm-tmln-0 { syntax: "*"; inherits: false; initial-value: auto; }',
      );
      expect(atProperty).toContain(
        '@property --anm-rng-0 { syntax: "*"; inherits: false; initial-value: normal; }',
      );
    });

    it('should keep the animation slot on the initial rule for viewEnter, with timeline and range left to @property', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'viewEnter',
            effects: [
              {
                effectId: 'kf1',
                duration: 500,
                keyframeEffect: {
                  name: 'myAnim',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules, atProperty } = _generate(config);

      const initialRule = cssRules.find(
        (r) => r.selectorSuffix === ':not([data-interact-enter="done"])',
      )!;
      expect(initialRule).toBeDefined();

      expect(findDecl(initialRule.declarations, (d) => isAnimationProp(d.name))).toBeDefined();
      expect(findDecl(initialRule.declarations, (d) => isTimelineProp(d.name))).toBeUndefined();
      expect(findDecl(initialRule.declarations, (d) => isRangeProp(d.name))).toBeUndefined();

      expect(atProperty).toContain(
        '@property --anm-tmln-0 { syntax: "*"; inherits: false; initial-value: auto; }',
      );
      expect(atProperty).toContain(
        '@property --anm-rng-0 { syntax: "*"; inherits: false; initial-value: normal; }',
      );
    });

    it('should produce a view-timeline rule for viewProgress trigger', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'viewProgress',
            effects: [
              {
                effectId: 'scroll1',
                keyframeEffect: {
                  name: 'parallax',
                  keyframes: [
                    { transform: 'translateY(50px)' },
                    { transform: 'translateY(-50px)' },
                  ],
                },
              },
            ],
          },
        ],
      };

      const { cssRules, listsRule } = _generate(config);

      const viewTimelineRule = cssRules.find((r) =>
        r.declarations.some((d) => isViewTimelineProp(d.name)),
      );
      expect(viewTimelineRule).toBeDefined();
      expect(viewTimelineRule!.declarations.find((d) => isViewTimelineProp(d.name))!.value).toBe(
        '--trigger-0',
      );
      expect(listsRule).toContain('view-timeline: var(--vw-tmln-0);');
    });

    it('should use matching ids between view-timeline and animation-timeline for viewProgress', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'viewProgress',
            effects: [
              {
                effectId: 'scroll1',
                rangeStart: { name: 'entry', offset: { value: 0, unit: 'percentage' } },
                rangeEnd: { name: 'exit', offset: { value: 100, unit: 'percentage' } },
                keyframeEffect: {
                  name: 'parallax',
                  keyframes: [
                    { transform: 'translateY(50px)' },
                    { transform: 'translateY(-50px)' },
                  ],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const viewTimelineRule = cssRules.find((r) =>
        r.declarations.some((d) => isViewTimelineProp(d.name)),
      )!;
      const triggerId = viewTimelineRule.declarations.find((d) =>
        isViewTimelineProp(d.name),
      )!.value;

      const effectRule = cssRules.find((r) => r.declarations.some((d) => isTimelineProp(d.name)))!;
      const timelineValue = String(
        effectRule.declarations.find((d) => isTimelineProp(d.name))!.value,
      );
      expect(timelineValue).toContain(triggerId);
    });

    it('should not produce a view-timeline rule for non-viewProgress triggers', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const viewTimelineRule = cssRules.find((r) =>
        r.declarations.some((d) => isViewTimelineProp(d.name)),
      );
      expect(viewTimelineRule).toBeUndefined();
    });

    it('should propagate conditions to view-timeline rule for viewProgress', () => {
      const config: InteractConfig = {
        effects: {},
        conditions: {
          desktop: { type: 'media', predicate: 'min-width: 1024px' },
        },
        interactions: [
          {
            key: 'el',
            trigger: 'viewProgress',
            conditions: ['desktop'],
            effects: [
              {
                effectId: 'scroll1',
                keyframeEffect: {
                  name: 'parallax',
                  keyframes: [
                    { transform: 'translateY(50px)' },
                    { transform: 'translateY(-50px)' },
                  ],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const viewTimelineRule = cssRules.find((r) =>
        r.declarations.some((d) => isViewTimelineProp(d.name)),
      )!;
      expect(viewTimelineRule).toBeDefined();
      expect(viewTimelineRule.media).toContain('min-width: 1024px');
    });
  });

  describe('effectToCSS - no effect property', () => {
    it('should emit nothing when the effect has no animation or transition and nothing set the slots', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [{ effectId: 'empty1' }],
          },
        ],
      };

      expect(_generate(config).cssRules).toEqual([]);
      expect(generate(config)).toBe('');
    });

    it('should reset only the slots a previous effect on the same target set to a non-default', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
              { effectId: 'empty1' },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const offRule = cssRules.find((r) =>
        r.declarations.some((d) => isAnimationProp(d.name) && d.value === 'none'),
      );
      expect(offRule).toBeDefined();

      expect(findDecl(offRule!.declarations, (d) => isCompositionProp(d.name))).toBeUndefined();
      expect(findDecl(offRule!.declarations, (d) => isTimelineProp(d.name))).toBeUndefined();
      expect(findDecl(offRule!.declarations, (d) => isRangeProp(d.name))).toBeUndefined();
    });

    it('should not reset a slot an earlier interaction set, since the later interaction gets its own slot', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
          {
            key: 'el',
            trigger: 'hover',
            effects: [{ effectId: 'empty1' }],
          },
        ],
      };

      const { cssRules } = _generate(config);

      expect(
        cssRules.some((r) =>
          r.declarations.some((d) => isAnimationProp(d.name) && d.value !== 'none'),
        ),
      ).toBe(true);
      expect(
        cssRules.some((r) =>
          r.declarations.some((d) => isAnimationProp(d.name) && d.value === 'none'),
        ),
      ).toBe(false);
    });

    it('should produce no keyframes for an effect with no animation', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [{ effectId: 'empty1' }],
          },
        ],
      };

      const result = generate(config);

      expect(result).not.toContain('@keyframes');
    });
  });

  describe('conditions flowing through to rules', () => {
    it('should set media on rules when effect has a media condition', () => {
      const config: InteractConfig = {
        effects: {},
        conditions: {
          desktop: { type: 'media', predicate: 'min-width: 1024px' },
        },
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                conditions: ['desktop'],
                keyframeEffect: {
                  name: 'fadeAnim',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);
      const effectRule = cssRules.find((r) => r.declarations.some((d) => isAnimationProp(d.name)))!;

      expect(effectRule.media).toContain('min-width: 1024px');
    });

    it('should set selectorCondition on rules when effect has a selector condition', () => {
      const config: InteractConfig = {
        effects: {},
        conditions: {
          visible: { type: 'selector', predicate: '.is-visible' },
        },
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                conditions: ['visible'],
                keyframeEffect: {
                  name: 'fadeAnim',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);
      const effectRule = cssRules.find((r) => r.declarations.some((d) => isAnimationProp(d.name)))!;

      expect(effectRule.selectorCondition).toContain('.is-visible');
    });

    it('should set both media and selectorCondition when both condition types are present', () => {
      const config: InteractConfig = {
        effects: {},
        conditions: {
          desktop: { type: 'media', predicate: 'min-width: 1024px' },
          visible: { type: 'selector', predicate: '.is-visible' },
        },
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                conditions: ['desktop', 'visible'],
                keyframeEffect: {
                  name: 'fadeAnim',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);
      const effectRule = cssRules.find((r) => r.declarations.some((d) => isAnimationProp(d.name)))!;

      expect(effectRule.media).toContain('min-width: 1024px');
      expect(effectRule.selectorCondition).toContain('.is-visible');
    });

    it('should propagate media condition to the state rule for transitions', () => {
      const config: InteractConfig = {
        effects: {},
        conditions: {
          desktop: { type: 'media', predicate: 'min-width: 1024px' },
        },
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'trans1',
                conditions: ['desktop'],
                transition: {
                  styleProperties: [{ name: 'opacity', value: '1' }],
                  duration: 500,
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);
      const stateRule = cssRules.find((r) => r.states?.includes('trans1'))!;

      expect(stateRule.media).toContain('min-width: 1024px');
    });

    it('should propagate conditions to the initial rule for viewEnter + once', () => {
      const config: InteractConfig = {
        effects: {},
        conditions: {
          desktop: { type: 'media', predicate: 'min-width: 1024px' },
        },
        interactions: [
          {
            key: 'el',
            trigger: 'viewEnter',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                conditions: ['desktop'],
                keyframeEffect: {
                  name: 'fadeAnim',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);
      const initialRule = cssRules.find((r) => r.selectorSuffix)!;

      expect(initialRule).toBeDefined();
      expect(initialRule.media).toContain('min-width: 1024px');
    });
  });

  describe('sequences', () => {
    it('should produce unique custom prop names per effect in a sequence', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            sequences: [
              {
                effects: [
                  {
                    effectId: 'kf1',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim1',
                      keyframes: [{ opacity: '0' }, { opacity: '1' }],
                    },
                  },
                  {
                    effectId: 'kf2',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim2',
                      keyframes: [{ opacity: '1' }, { opacity: '0' }],
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config, { reducedMotionPolicy: 'ignore' });

      const animRules = cssRules.filter(
        (r) =>
          r.declarations.some((d) => isAnimationProp(d.name)) &&
          !r.declarations.some((d) => String(d.value).includes('var(')),
      );
      expect(animRules.length).toBeGreaterThanOrEqual(2);

      const animPropNames = animRules.flatMap((r) =>
        r.declarations.filter((d) => isAnimationProp(d.name)).map((d) => d.name),
      );
      const uniqueNames = new Set(animPropNames);
      expect(uniqueNames.size).toBe(animPropNames.length);

      const timelinePropNames = animRules.flatMap((r) =>
        r.declarations.filter((d) => isTimelineProp(d.name)).map((d) => d.name),
      );
      expect(new Set(timelinePropNames).size).toBe(timelinePropNames.length);

      const rangePropNames = animRules.flatMap((r) =>
        r.declarations.filter((d) => isRangeProp(d.name)).map((d) => d.name),
      );
      expect(new Set(rangePropNames).size).toBe(rangePropNames.length);
    });

    it('should add a coordinated-list rule per target in a sequence', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            sequences: [
              {
                effects: [
                  {
                    effectId: 'kf1',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim1',
                      keyframes: [{ opacity: '0' }, { opacity: '1' }],
                    },
                  },
                  {
                    effectId: 'kf2',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim2',
                      keyframes: [{ opacity: '1' }, { opacity: '0' }],
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const seqCoordListRule = cssRules.find((r) =>
        r.declarations.some((d) => isAnimationProp(d.name) && String(d.value).includes('var(')),
      );
      expect(seqCoordListRule).toBeDefined();

      const timelineDecl = seqCoordListRule!.declarations.find(
        (d) => isTimelineProp(d.name) && String(d.value).includes('var('),
      );
      expect(timelineDecl).toBeDefined();

      const rangeDecl = seqCoordListRule!.declarations.find(
        (d) => isRangeProp(d.name) && String(d.value).includes('var('),
      );
      expect(rangeDecl).toBeDefined();
    });

    it('should write the interaction custom property directly when a sequence target takes a single slot', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            sequences: [
              {
                effects: [
                  {
                    effectId: 'kf1',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim1',
                      keyframes: [{ opacity: '0' }, { opacity: '1' }],
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const { cssRules, atProperty } = _generate(config);

      const animDecls = cssRules
        .flatMap((r) => r.declarations)
        .filter((d) => isAnimationProp(d.name));
      expect(animDecls.map((d) => d.name)).toContain('--anm-0');
      expect(animDecls.some((d) => d.name.includes('-slot-'))).toBe(false);
      expect(animDecls.some((d) => String(d.value).includes('var('))).toBe(false);
      expect(atProperty.some((rule) => rule.includes('-slot-'))).toBe(false);
    });

    it('should write the transition custom property directly for a single-effect sequence', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            sequences: [
              {
                effects: [
                  {
                    effectId: 'trans1',
                    transition: {
                      styleProperties: [{ name: 'opacity', value: '1' }],
                      duration: 500,
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const { cssRules, atProperty } = _generate(config);

      const transDecls = cssRules
        .flatMap((r) => r.declarations)
        .filter((d) => isTransitionProp(d.name));
      expect(transDecls.map((d) => d.name)).toEqual(['--trns-0']);
      expect(String(transDecls[0].value)).toContain('opacity');
      expect(atProperty.some((rule) => rule.includes('-slot-'))).toBe(false);
    });

    it('should only use slots for the targets that repeat within the sequence', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            sequences: [
              {
                effects: [
                  {
                    effectId: 'kf1',
                    key: 'repeated',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim1',
                      keyframes: [{ opacity: '0' }, { opacity: '1' }],
                    },
                  },
                  {
                    effectId: 'kf2',
                    key: 'repeated',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim2',
                      keyframes: [{ opacity: '1' }, { opacity: '0' }],
                    },
                  },
                  {
                    effectId: 'kf3',
                    key: 'single',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim3',
                      keyframes: [{ opacity: '0' }, { opacity: '1' }],
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config, { reducedMotionPolicy: 'ignore' });

      const animPropsByKey = (key: string) =>
        cssRules
          .filter((r) => r.key === key)
          .flatMap((r) => r.declarations)
          .filter((d) => isAnimationProp(d.name));

      const repeated = animPropsByKey('repeated');
      expect(repeated.filter((d) => d.name === '--anm-slot-0')).toHaveLength(1);
      expect(repeated.filter((d) => d.name === '--anm-slot-1')).toHaveLength(1);
      expect(repeated.find((d) => d.name === '--anm-0')!.value).toBe(
        'var(--anm-slot-0), var(--anm-slot-1)',
      );

      const single = animPropsByKey('single');
      expect(single.some((d) => d.name.includes('-slot-'))).toBe(false);
      expect(single.find((d) => d.name === '--anm-0')).toBeDefined();
    });

    describe('staggered delay', () => {
      const staggerConfig = (
        sequence: Partial<InteractConfig['interactions'][number]['sequences']>[number] = {},
      ): InteractConfig => ({
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            sequences: [
              {
                offset: 120,
                ...sequence,
                effects: [
                  {
                    effectId: 'kf1',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim1',
                      keyframes: [{ opacity: '0' }, { opacity: '1' }],
                    },
                  },
                ],
              } as any,
            ],
          },
        ],
      });

      const animationValue = (config: InteractConfig) => {
        const { cssRules } = _generate(config);

        return cssRules
          .flatMap((r) => r.declarations)
          .filter((d) => isAnimationProp(d.name) && !String(d.value).includes('var(--anm'))
          .map((d) => String(d.value))
          .join('\n');
      };

      it('should express the stagger as a calc() over the sequence index custom properties', () => {
        const value = animationValue(staggerConfig());

        expect(value).toContain('calc(');
        expect(value).toContain('var(--motion-seq-0-0-index, 0)');
        expect(value).toContain('var(--motion-seq-0-0-last, 1)');
      });

      it('should derive the sequence id from the config position so the runtime matches', () => {
        const config = staggerConfig();
        const second = staggerConfig().interactions[0];
        second.key = 'el2';
        config.interactions.push(second);

        const value = animationValue(config);

        expect(value).toContain('--motion-seq-0-0-index');
        expect(value).toContain('--motion-seq-1-0-index');
      });

      it('should honour an explicit sequenceId', () => {
        expect(animationValue(staggerConfig({ sequenceId: 'my-seq' }))).toContain(
          'var(--motion-my-seq-index, 0)',
        );
      });

      it('should fold the sequence delay into the calc() base', () => {
        expect(animationValue(staggerConfig({ delay: 40 }))).toContain('calc((40 +');
      });

      it('should apply the offsetEasing inside the calc()', () => {
        const ratio = '(var(--motion-seq-0-0-index, 0) / var(--motion-seq-0-0-last, 1))';

        expect(animationValue(staggerConfig({ offsetEasing: 'quadIn' }))).toContain(
          `${ratio} * ${ratio}`,
        );
      });

      it('should emit a plain delay when the sequence has no offset', () => {
        const value = animationValue(staggerConfig({ offset: 0, delay: 40 }));

        expect(value).not.toContain('calc(');
        expect(value).toContain('40ms');
      });

      it('should skip a sequence whose offsetEasing is a function', () => {
        const { cssRules } = _generate(staggerConfig({ offsetEasing: (p: number) => p ** 2 }));

        expect(
          cssRules.flatMap((r) => r.declarations).filter((d) => isAnimationProp(d.name)),
        ).toHaveLength(0);
      });
    });

    it('should apply sequence-level conditions to the coordinated-list rule', () => {
      const config: InteractConfig = {
        effects: {},
        conditions: {
          desktop: { type: 'media', predicate: 'min-width: 1024px' },
        },
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            sequences: [
              {
                conditions: ['desktop'],
                effects: [
                  {
                    effectId: 'kf1',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim1',
                      keyframes: [{ opacity: '0' }, { opacity: '1' }],
                    },
                  },
                  {
                    effectId: 'kf2',
                    duration: 300,
                    keyframeEffect: {
                      name: 'anim2',
                      keyframes: [{ opacity: '1' }, { opacity: '0' }],
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config);

      const seqListRules = cssRules.filter(
        (r) =>
          r.declarations.some((d) => String(d.value).includes('var(')) &&
          r.declarations.some(
            (d) => isAnimationProp(d.name) || isCompositionProp(d.name) || isTransitionProp(d.name),
          ),
      );
      const conditionedRule = seqListRules.find((r) => r.media);
      expect(conditionedRule).toBeDefined();
      expect(conditionedRule!.media).toContain('min-width: 1024px');
    });
  });

  describe('cross-interaction coordinated lists', () => {
    it('should produce coordinated list with two custom properties when two interactions target the same element', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
          {
            key: 'el',
            trigger: 'hover',
            effects: [
              {
                effectId: 'kf2',
                duration: 300,
                keyframeEffect: {
                  name: 'anim2',
                  keyframes: [{ opacity: '1' }, { opacity: '0' }],
                },
              },
            ],
          },
        ],
      };

      const { listsRule } = _generate(config);
      const { selectors, declarations } = parseListsRule(listsRule);

      expect(selectors).toEqual(['[data-interact-key="el"] > :first-child']);

      const animationDecl = declarations.find((d) => d.name === 'animation');
      expect(animationDecl).toBeDefined();
      expect(animationDecl!.value).toBe('var(--anm-0), var(--anm-1)');

      const timelineDecl = declarations.find((d) => d.name === 'animation-timeline');
      expect(timelineDecl).toBeDefined();
      expect(timelineDecl!.value).toBe('var(--anm-tmln-0), var(--anm-tmln-1)');

      const rangeDecl = declarations.find((d) => d.name === 'animation-range');
      expect(rangeDecl).toBeDefined();
      expect(rangeDecl!.value).toBe('var(--anm-rng-0), var(--anm-rng-1)');
    });

    it('should produce a single coordinated-list rule covering all targets', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el-a',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
          {
            key: 'el-b',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf2',
                duration: 300,
                keyframeEffect: {
                  name: 'anim2',
                  keyframes: [{ opacity: '1' }, { opacity: '0' }],
                },
              },
            ],
          },
        ],
      };

      const { listsRule } = _generate(config);
      const { selectors, declarations } = parseListsRule(listsRule);

      expect(selectors).toEqual([
        '[data-interact-key="el-a"] > :first-child',
        '[data-interact-key="el-b"] > :first-child',
      ]);

      const animationDecl = declarations.find((d) => d.name === 'animation');
      expect(animationDecl).toBeDefined();
      expect(animationDecl!.value).toBe('var(--anm-0)');
    });
  });

  describe('namedEffect keyframe slots', () => {
    const style = ({ suffix = '', ...options }: { suffix?: string }) => [
      {
        ...options,
        name: `test-move${suffix}`,
        custom: { [`--test-move${suffix}-x`]: '10px' },
        keyframes: [{ translate: `var(--test-move${suffix}-x)` }, { translate: '0px' }],
      },
    ];
    registerEffects({
      TestMove: {
        web: style,
        style,
        getNames: ({ suffix = '' }: { suffix?: string }) => [`test-move${suffix}`],
      },
    } as any);

    const effect = (effectId: string) => ({
      effectId,
      duration: 100,
      namedEffect: { type: 'TestMove' },
    });

    it('gives an effect whose keyframes are already used on its target the next free slot', () => {
      const { keyframes, cssRules } = _generate({
        interactions: [
          { key: 'a', trigger: 'viewEnter', effects: [effect('first')] },
          { key: 'a', trigger: 'click', effects: [effect('second')] },
        ],
      });

      expect([...keyframes.keys()]).toEqual(['test-move', 'test-move-1']);
      const declared = cssRules.flatMap(({ declarations }) => declarations.map(({ name }) => name));
      expect(declared).toEqual(expect.arrayContaining(['--test-move-x', '--test-move-1-x']));
    });

    it('shares each slot between targets', () => {
      const { keyframes } = _generate({
        interactions: ['a', 'b'].flatMap((key) => [
          { key, trigger: 'viewEnter' as const, effects: [effect(`${key}-first`)] },
          { key, trigger: 'click' as const, effects: [effect(`${key}-second`)] },
        ]),
      });

      expect([...keyframes.keys()]).toEqual(['test-move', 'test-move-1']);
    });

    it('keeps effects of the same interaction on a target in one slot, as they override each other', () => {
      const { keyframes } = _generate({
        interactions: [
          {
            key: 'a',
            trigger: 'viewEnter',
            effects: [effect('first'), effect('second'), effect('third')],
          },
        ],
      });

      expect([...keyframes.keys()]).toEqual(['test-move']);
    });

    it('assigns slots to sequence effects by their position', () => {
      const { keyframes } = _generate({
        interactions: [
          {
            key: 'a',
            trigger: 'viewEnter',
            effects: [effect('first')],
            sequences: [{ offset: 100, effects: [effect('second'), effect('third')] }],
          },
        ],
      });

      expect([...keyframes.keys()]).toEqual(['test-move', 'test-move-1', 'test-move-2']);
    });

    it("keeps a sequence's only effect on a target in the interaction's slot, as they share its list entry", () => {
      const { keyframes } = _generate({
        interactions: [
          {
            key: 'a',
            trigger: 'viewEnter',
            effects: [effect('first')],
            sequences: [{ offset: 100, effects: [effect('second')] }],
          },
        ],
      });

      expect([...keyframes.keys()]).toEqual(['test-move']);
    });

    it('slots effects the same way at runtime', () => {
      const config = {
        interactions: [
          { key: 'a', trigger: 'viewEnter' as const, effects: [effect('first')] },
          { key: 'a', trigger: 'click' as const, effects: [effect('second')] },
        ],
      };
      const suffixes = [...getKeyframeSlots(config).entries()];

      expect(suffixes).toEqual([['1:0', '-1']]);
      const instance = Interact.create(config);
      expect(
        config.interactions.map(({ effects }) => (effects[0] as { suffix?: string }).suffix),
      ).toEqual([undefined, '-1']);
      instance.destroy();
    });

    it('shares the keyframes between different targets', () => {
      const { keyframes } = _generate({
        interactions: [
          { key: 'a', trigger: 'viewEnter', effects: [effect('first')] },
          { key: 'b', trigger: 'viewEnter', effects: [effect('second')] },
        ],
      });

      expect([...keyframes.keys()]).toEqual(['test-move']);
    });
  });

  describe('viewProgress timelines', () => {
    const scrub = (effectId: string) => ({
      effectId,
      keyframeEffect: { name: effectId, keyframes: [{ opacity: 0 }, { opacity: 1 }] },
    });
    const timelinesOf = (cssRules: CSSRuleData[]) =>
      cssRules.flatMap(({ key, media, declarations }) =>
        declarations
          .filter(({ name }) => isViewTimelineProp(name))
          .map(({ name, value }) => ({ key, media, name, value })),
      );

    it('lists the timelines of all viewProgress interactions of a source', () => {
      const { cssRules, listsRule } = _generate({
        interactions: [
          { key: 'a', trigger: 'viewProgress', effects: [scrub('in')] },
          { key: 'a', trigger: 'viewProgress', effects: [scrub('out')] },
          { key: 'b', trigger: 'viewProgress', effects: [scrub('other')] },
        ],
      });

      expect(timelinesOf(cssRules)).toEqual([
        { key: 'a', media: '', name: '--vw-tmln-0', value: '--trigger-0' },
        { key: 'a', media: '', name: '--vw-tmln-1', value: '--trigger-1' },
        { key: 'b', media: '', name: '--vw-tmln-0', value: '--trigger-2' },
      ]);
      expect(listsRule).toContain('view-timeline: var(--vw-tmln-0), var(--vw-tmln-1);');
    });

    it("keeps each timeline under its interaction's conditions", () => {
      const { cssRules } = _generate({
        conditions: { desktop: { type: 'media', predicate: 'min-width: 1024px' } },
        interactions: [
          { key: 'a', trigger: 'viewProgress', effects: [scrub('in')] },
          { key: 'a', trigger: 'viewProgress', conditions: ['desktop'], effects: [scrub('out')] },
        ],
      });

      const [always, desktop] = timelinesOf(cssRules);
      expect(always).toMatchObject({ name: '--vw-tmln-0', value: '--trigger-0' });
      expect(always.media).toBeFalsy();
      expect(desktop).toMatchObject({ name: '--vw-tmln-1', value: '--trigger-1' });
      expect(desktop.media).toContain('min-width: 1024px');
    });

    // a named view timeline is only visible to its source's subtree, so a sibling target can't find it
    it('scopes the timelines that animate other elements to the page', () => {
      const css = generate({
        interactions: [
          { key: 'a', trigger: 'viewProgress', effects: [{ ...scrub('sibling'), key: 'b' }] },
          { key: 'a', trigger: 'viewProgress', effects: [scrub('self')] },
          {
            key: 'c',
            selector: '.source',
            trigger: 'viewProgress',
            effects: [{ ...scrub('other'), selector: '.target' }],
          },
        ],
      });

      expect(css).toContain(':root {\n  timeline-scope: --trigger-0, --trigger-2;\n}');
    });

    it('does not scope the timelines that only animate their source', () => {
      const css = generate({
        interactions: [
          {
            key: 'a',
            trigger: 'viewProgress',
            effects: [scrub('in'), { ...scrub('out'), key: 'a' }],
          },
          { key: 'a', trigger: 'viewEnter', effects: [{ ...scrub('enter'), key: 'b' }] },
        ],
      });

      expect(css).not.toContain('timeline-scope');
    });
  });

  describe('multiple configs (configIndex option)', () => {
    const scrubOf = (source: string, effectId: string): InteractConfig => ({
      interactions: [
        {
          key: source,
          trigger: 'viewProgress',
          effects: [
            {
              key: 'shared',
              effectId,
              keyframeEffect: { name: effectId, keyframes: [{ opacity: 0 }, { opacity: 1 }] },
            },
          ],
        },
      ],
    });

    it('suffixes the list custom properties and trigger names with the config index', () => {
      const { cssRules, atProperty } = _generate(scrubOf('a', 'fade'), { configIndex: 1 });
      const names = cssRules.flatMap(({ declarations }) => declarations.map(({ name }) => name));

      expect(names).toEqual(
        expect.arrayContaining(['--vw-tmln-c1-0', '--anm-c1-0', '--anm-tmln-c1-0']),
      );
      expect(names.filter((name) => /^--[a-z-]+-\d+$/.test(name))).toEqual([]);
      expect(cssRules.find(({ key }) => key === 'a')!.declarations[0].value).toBe('--trigger-c1-0');
      expect(atProperty).toContain(
        '@property --anm-c1-0 { syntax: "*"; inherits: false; initial-value: none; }',
      );
    });

    it('concatenates the lists of the configs before it on the elements it targets', () => {
      const { listsRule, atProperty } = _generate(scrubOf('a', 'fade'), { configIndex: 1 });

      expect(listsRule).toContain('--anm-c1: var(--anm-c1-0);');
      expect(listsRule).toContain('animation: var(--anm-c0), var(--anm-c1);');
      expect(listsRule).toContain('view-timeline: var(--vw-tmln-c0), var(--vw-tmln-c1);');
      expect(atProperty).toContain(
        '@property --anm-c0 { syntax: "*"; inherits: false; initial-value: none; }',
      );
      expect(atProperty).toContain(
        '@property --anm-c1 { syntax: "*"; inherits: false; initial-value: none; }',
      );
    });

    it('scopes the timelines of the configs before it to the page', () => {
      const { timelineScopeRule } = _generate(scrubOf('a', 'fade'), { configIndex: 2 });

      expect(timelineScopeRule).toBe(
        ':root {\n  --tmln-scp-c2: --trigger-c2-0;\n  timeline-scope: var(--tmln-scp-c0, --_), var(--tmln-scp-c1, --_), var(--tmln-scp-c2, --_);\n}',
      );
    });

    it('keeps the legacy names without a config index', () => {
      const { listsRule, timelineScopeRule } = _generate(scrubOf('a', 'fade'));

      expect(listsRule).toContain('animation: var(--anm-0);');
      expect(listsRule).not.toContain('-c0');
      expect(timelineScopeRule).toBe(':root {\n  timeline-scope: --trigger-0;\n}');
    });

    const unnamed = (): InteractConfig => ({
      interactions: [
        {
          key: 'a',
          trigger: 'click',
          effects: [
            { duration: 100, keyframeEffect: { keyframes: [{ opacity: 0 }] } },
            { transition: { duration: 100, styleProperties: [{ name: 'color', value: 'red' }] } },
          ],
          sequences: [
            { effects: [{ duration: 100, keyframeEffect: { keyframes: [{ opacity: 0 }] } }] },
          ],
        },
      ],
    });

    it('suffixes the ids of unnamed effects and sequences with the config index', () => {
      const { keyframes, cssRules } = _generate(unnamed(), { configIndex: 1 });

      expect([...keyframes.keys()]).toEqual(['eff-c1-0-0', 'seq-c1-0-0-eff-0']);
      expect(cssRules.find(({ states }) => states)!.states).toEqual(['eff-c1-0-1']);
    });

    it('gives unnamed effects and sequences the same ids at runtime', () => {
      const idsOf = ({ interactions: [{ effects, sequences }] }: InteractConfig) => [
        ...effects!.map((effect) => (effect as { effectId: string }).effectId),
        ...sequences!.flatMap((sequence) =>
          (sequence as { effects: { keyframeEffect: { name: string } }[] }).effects.map(
            ({ keyframeEffect }) => keyframeEffect.name,
          ),
        ),
      ];
      const generated = unnamed();
      _generate(generated, { configIndex: 1 });
      const config = unnamed();
      const instance = Interact.create(config, { configIndex: 1 });

      expect(idsOf(config)).toEqual(['eff-c1-0-0', 'eff-c1-0-1', 'seq-c1-0-0-eff-0']);
      expect(idsOf(config)).toEqual(idsOf(generated));
      instance.destroy();
    });
  });

  describe('effect parts', () => {
    const style = (options: { suffix?: string }) => [
      { ...options, name: 'bg-media', part: 'MEDIA_WRAPPER', keyframes: [{ opacity: 0 }] },
      { ...options, name: 'bg-img', part: 'MEDIA', keyframes: [{ opacity: 0 }] },
    ];
    registerEffects({
      TestBgParts: { web: style, style, getNames: () => ['bg-media', 'bg-img'] },
    } as any);

    it('declares the animations of each part on that part', () => {
      const { cssRules, listsRule } = _generate({
        interactions: [
          {
            key: 'a',
            trigger: 'viewProgress',
            effects: [{ effectId: 'bg', namedEffect: { type: 'TestBgParts' } as any }],
          },
        ],
      });

      const animationOf = (childSelector: string) =>
        cssRules
          .find((rule) => rule.childSelector === childSelector)
          ?.declarations.find(({ name }) => name === '--anm-0')?.value;

      expect(animationOf('[data-motion-part~="MEDIA_WRAPPER"]')).toMatch(/^bg-media /);
      expect(animationOf('[data-motion-part~="MEDIA"]')).toMatch(/^bg-img /);
      expect(animationOf('> :first-child')).toBeUndefined();
      expect(listsRule).toContain(
        '[data-interact-key="a"] > :first-child, [data-interact-key="a"] [data-motion-part~="MEDIA_WRAPPER"], [data-interact-key="a"] [data-motion-part~="MEDIA"] {',
      );
    });
  });

  describe('_generate endpoint edge cases', () => {
    it('should return empty cssRules for empty interactions array', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [],
      };

      const { cssRules, keyframes } = _generate(config);

      expect(cssRules).toEqual([]);
      expect(keyframes).toEqual(new Map<string, Keyframe[]>());
    });

    it('should produce no rules for interaction with empty effects and sequences', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [],
            sequences: [],
          },
        ],
      };

      const { cssRules } = _generate(config);

      expect(cssRules).toEqual([]);
    });

    it('should use > :first-child child selector when useFirstChild is true (default)', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'e1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config, true);

      const ruleWithChild = cssRules.find((r) => r.childSelector === '> :first-child');
      expect(ruleWithChild).toBeDefined();
    });

    it('should not use > :first-child child selector when useFirstChild is false', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'e1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules } = _generate(config, false);

      expect(cssRules).not.toEqual([]);
      const ruleWithFirstChild = cssRules.find((r) => r.childSelector === '> :first-child');
      expect(ruleWithFirstChild).toBeUndefined();
    });

    it('should include rules from both effects and sequences in the same interaction', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'directAnim',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
            ],
            sequences: [
              {
                effects: [
                  {
                    effectId: 'kf2',
                    duration: 300,
                    keyframeEffect: {
                      name: 'seqAnim',
                      keyframes: [{ opacity: '1' }, { opacity: '0' }],
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = generate(config);

      expect(result).toContain('directAnim');
      expect(result).toContain('seqAnim');
    });

    it('should use same custom prop names for multiple effects on the same target in one interaction (cascade override)', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'el',
            trigger: 'click',
            effects: [
              {
                effectId: 'kf1',
                duration: 300,
                keyframeEffect: {
                  name: 'anim1',
                  keyframes: [{ opacity: '0' }, { opacity: '1' }],
                },
              },
              {
                effectId: 'kf2',
                duration: 300,
                keyframeEffect: {
                  name: 'anim2',
                  keyframes: [{ opacity: '1' }, { opacity: '0' }],
                },
              },
            ],
          },
        ],
      };

      const { cssRules, listsRule } = _generate(config);

      const effectRules = cssRules.filter((r) =>
        r.declarations.some((d) => isAnimationProp(d.name)),
      );
      expect(effectRules.length).toBeGreaterThanOrEqual(2);

      const animPropNames = effectRules.map(
        (r) => r.declarations.find((d) => isAnimationProp(d.name))!.name,
      );
      expect(new Set(animPropNames).size).toBe(1);

      const { declarations } = parseListsRule(listsRule);
      const animationDecl = declarations.find((d) => d.name === 'animation');
      expect(animationDecl).toBeDefined();
      expect(animationDecl!.value).toBe('var(--anm-0)');
    });
  });

  describe('options argument', () => {
    const config: InteractConfig = {
      effects: {},
      interactions: [
        {
          key: 'el',
          trigger: 'click',
          effects: [
            {
              effectId: 'e1',
              duration: 300,
              keyframeEffect: {
                name: 'anim1',
                keyframes: [{ opacity: '0' }, { opacity: '1' }],
              },
            },
          ],
        },
      ],
    };

    it('should default useFirstChild to true when no options are passed', () => {
      const { cssRules } = _generate(config);

      expect(cssRules.find((r) => r.childSelector === '> :first-child')).toBeDefined();
    });

    it('should treat a boolean options argument as the legacy useFirstChild', () => {
      expect(
        _generate(config, false).cssRules.find((r) => r.childSelector === '> :first-child'),
      ).toBeUndefined();
      expect(
        _generate(config, true).cssRules.find((r) => r.childSelector === '> :first-child'),
      ).toBeDefined();
    });

    it('should read useFirstChild from an options object', () => {
      expect(
        _generate(config, { useFirstChild: false }).cssRules.find(
          (r) => r.childSelector === '> :first-child',
        ),
      ).toBeUndefined();
      expect(
        _generate(config, { useFirstChild: true }).cssRules.find(
          (r) => r.childSelector === '> :first-child',
        ),
      ).toBeDefined();
    });

    it('should default useFirstChild to true when the options object omits it', () => {
      const { cssRules } = _generate(config, { plugins: {} });

      expect(cssRules.find((r) => r.childSelector === '> :first-child')).toBeDefined();
    });
  });

  describe('plugin styles (generate `plugins` option)', () => {
    it('appends CSS from an interaction-level $-field generator, without inspecting the value', () => {
      const calls: Array<{ value: unknown; ctx: any }> = [];
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'hero',
            trigger: 'viewEnter',
            $splitText: { container: '.title', type: 'chars' },
            effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
          },
        ],
      };

      const result = generate(config, {
        plugins: {
          splitText: (value, ctx) => {
            calls.push({ value, ctx });
            const { container } = value as { container: string };
            return [
              {
                declarations: [{ name: 'visibility', value: 'hidden' }],
                selectorSuffix: ` ${container}`,
              },
            ];
          },
        },
      });

      expect(calls).toHaveLength(1);
      expect(calls[0].value).toEqual({ container: '.title', type: 'chars' });
      expect(calls[0].ctx.key).toBe('hero');
      expect(calls[0].ctx.scope).toBe('interaction');
      expect(result).toContain('[data-interact-key="hero"] .title {\n  visibility: hidden;\n}');
    });

    it('does nothing when no plugins option is passed', () => {
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'hero',
            trigger: 'viewEnter',
            $splitText: { container: '.title' },
            effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
          },
        ],
      };

      expect(() => generate(config)).not.toThrow();
      expect(generate(config)).not.toContain('.title');
    });

    it('skips $-fields with no matching generator', () => {
      const splitText = vi.fn(() => [
        {
          declarations: [{ name: 'name', value: 'value' }],
          selectorSuffix: '.x',
        },
      ]);
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'hero',
            trigger: 'viewEnter',
            $unknownPlugin: { foo: 1 },
            effects: [{ effectId: 'fadeIn', namedEffect: { type: 'fadeIn' } }],
          },
        ],
      };

      const result = generate(config, { plugins: { splitText } });
      expect(splitText).not.toHaveBeenCalled();
      expect(result).not.toContain('.x {');
    });

    it('routes effect-level $-fields with the resolved target key and effect scope', () => {
      const seen: Array<{ key: string; scope: string }> = [];
      const config: InteractConfig = {
        effects: {},
        interactions: [
          {
            key: 'source',
            trigger: 'viewEnter',
            effects: [
              {
                key: 'target',
                $splitText: { container: '.h' },
                effectId: 'fadeIn',
                namedEffect: { type: 'fadeIn' },
              },
            ],
          },
        ],
      };

      generate(config, {
        plugins: {
          splitText: (_value, ctx) => {
            seen.push({ key: ctx.key, scope: ctx.scope });
            return [];
          },
        },
      });

      expect(seen).toContainEqual({
        key: 'target',
        scope: 'effect',
      });
    });
  });
});

describe('css reducedMotionPolicy', () => {
  const NO_PREFERENCE = '(prefers-reduced-motion: no-preference)';
  const REDUCE = '(prefers-reduced-motion: reduce)';

  const slide = {
    keyframeEffect: { name: 'slide', keyframes: [{ translate: '-10px' }, { translate: '0' }] },
    duration: 800,
    delay: 100,
  };
  const fade = {
    keyframeEffect: { name: '', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
    duration: 300,
  };

  const configWith = (effect: object, rest: Partial<InteractConfig> = {}): InteractConfig => ({
    effects: { fade },
    interactions: [{ key: 'a', trigger: 'hover', effects: [effect] }],
    ...rest,
  });

  const declarationsByMedia = (cssRules: CSSRuleData[]) =>
    cssRules.map(({ media, declarations }) => ({ media, declarations }));

  it('emits each variant under exclusive media into the same list entry', () => {
    const { cssRules, listsRule, atProperty } = _generate(
      configWith({ ...slide, reducedMotionPolicy: 'collapse' }),
    );
    const plain = _generate(configWith(slide));

    const animationLists = (value: string) => [
      { _listPropertyName: 'animation', name: '--anm-0', value: expect.stringContaining(value) },
    ];
    expect(declarationsByMedia(cssRules)).toEqual([
      { media: NO_PREFERENCE, declarations: animationLists('slide 800ms 100ms') },
      { media: REDUCE, declarations: animationLists('slide 1ms 100ms') },
    ]);
    expect(listsRule).toBe(plain.listsRule);
    expect(atProperty).toEqual(plain.atProperty);
  });

  it('emits the effect under no-preference only for cancel, its initial rules included', () => {
    const { cssRules } = _generate({
      interactions: [
        {
          key: 'a',
          trigger: 'viewEnter',
          effects: [{ ...slide, reducedMotionPolicy: 'cancel' }],
        },
      ],
    });

    expect(cssRules.length).toBeGreaterThan(1);
    cssRules.forEach(({ media }) => expect(media).toBe(NO_PREFERENCE));
  });

  it('emits the replacement under reduce, its keyframes named by its id', () => {
    const { cssRules, keyframes } = _generate(
      configWith({ ...slide, reducedMotionPolicy: 'fade' }),
    );

    expect([...keyframes.keys()]).toEqual(['slide', 'fade']);
    expect(cssRules.find(({ media }) => media === REDUCE)!.declarations).toContainEqual(
      expect.objectContaining({
        name: '--anm-0',
        value: expect.stringContaining('fade 300ms 0ms'),
      }),
    );
  });

  it('only hides a collapsed entrance until it enters, leaving its animation to the runtime', () => {
    const { cssRules } = _generate({
      interactions: [
        {
          key: 'a',
          trigger: 'viewEnter',
          effects: [{ ...slide, reducedMotionPolicy: 'collapse' }],
        },
      ],
    });
    const reduced = cssRules.filter(({ media }) => media === REDUCE);

    expect(reduced.map(({ selectorSuffix }) => selectorSuffix)).toEqual([
      ':not([data-interact-enter])',
    ]);
    expect(reduced[0].declarations).toBe(DEFAULT_INITIAL);
    expect(
      cssRules
        .filter(({ media }) => media === NO_PREFERENCE)
        .map(({ selectorSuffix }) => selectorSuffix),
    ).toEqual([':not([data-interact-enter])', ':not([data-interact-enter="done"])']);
  });

  it('collapses a transition to a 0ms one keeping its delay, and its state applies under both', () => {
    const transition = {
      transition: {
        duration: 300,
        delay: 100,
        styleProperties: [{ name: 'opacity', value: '0.5' }],
      },
      reducedMotionPolicy: 'collapse',
    };
    const { cssRules } = _generate(configWith(transition));

    expect(
      cssRules.map(({ media, states, declarations }) => ({ media, states, declarations })),
    ).toEqual([
      {
        media: NO_PREFERENCE,
        states: undefined,
        declarations: [{ name: '--trns-0', value: 'opacity 300ms ease 100ms' }],
      },
      {
        media: NO_PREFERENCE,
        states: ['eff-0-0'],
        declarations: [{ name: 'opacity', value: '0.5' }],
      },
      {
        media: REDUCE,
        states: undefined,
        declarations: [{ name: '--trns-0', value: 'opacity 0ms ease 100ms' }],
      },
      { media: REDUCE, states: ['eff-0-0'], declarations: [{ name: 'opacity', value: '0.5' }] },
    ]);
  });

  it('falls back, under each variant, only the entries assigned before its effect', () => {
    const { cssRules } = _generate({
      effects: { custom: { customEffect: () => {}, duration: 300 } },
      interactions: [
        {
          key: 'a',
          trigger: 'hover',
          effects: [
            { ...slide, reducedMotionPolicy: 'ignore' },
            { ...slide, reducedMotionPolicy: 'custom' },
          ],
        },
      ],
    });

    expect(declarationsByMedia(cssRules)).toEqual([
      { media: '', declarations: [expect.objectContaining({ name: '--anm-0' })] },
      { media: NO_PREFERENCE, declarations: [expect.objectContaining({ name: '--anm-0' })] },
      { media: REDUCE, declarations: [{ name: '--anm-0', value: 'none' }] },
    ]);
  });

  it('inherits the policy from the interaction and the instance, the effect taking precedence', () => {
    const fromInteraction = _generate(
      {
        effects: { fade },
        interactions: [
          {
            key: 'a',
            trigger: 'hover',
            reducedMotionPolicy: 'cancel',
            effects: [slide, { key: 'b', ...slide, reducedMotionPolicy: 'ignore' }],
          },
          { key: 'c', trigger: 'hover', effects: [slide] },
        ],
      },
      { reducedMotionPolicy: 'ignore' },
    );

    expect(fromInteraction.cssRules.map(({ key, media }) => ({ key, media }))).toEqual([
      { key: 'a', media: NO_PREFERENCE },
      { key: 'b', media: '' },
      { key: 'c', media: '' },
    ]);
  });

  it('takes the instance policy and forcing from Interact.setup()', () => {
    Interact.setup({ reducedMotionPolicy: 'cancel', forceReducedMotion: true });

    try {
      expect(_generate(configWith(slide)).cssRules).toEqual([]);
    } finally {
      Interact.setup({ reducedMotionPolicy: 'collapse', forceReducedMotion: false });
    }
  });

  it('inherits the policy from the sequence, the effect taking precedence', () => {
    const { cssRules } = _generate({
      sequences: {
        seq: { effects: [slide, { key: 'b', ...slide, reducedMotionPolicy: 'ignore' }] },
      },
      interactions: [
        {
          key: 'a',
          trigger: 'click',
          reducedMotionPolicy: 'collapse',
          sequences: [{ sequenceId: 'seq', reducedMotionPolicy: 'cancel' }],
        },
      ],
    });

    const effectRules = cssRules.filter(({ declarations }) =>
      declarations.some(({ name }) => name.includes('slot') || name === '--anm-0'),
    );
    expect(effectRules.map(({ key, media }) => ({ key, media }))).toEqual([
      { key: 'a', media: NO_PREFERENCE },
      { key: 'b', media: NO_PREFERENCE },
      { key: 'b', media: REDUCE },
    ]);
  });

  it('collapses the stagger under reduce, unless the sequence ignores it', () => {
    const staggerOf = (reducedMotionPolicy: string) =>
      _generate({
        interactions: [
          {
            key: 'a',
            trigger: 'click',
            sequences: [
              {
                offset: 100,
                reducedMotionPolicy,
                effects: [{ ...slide, reducedMotionPolicy: 'ignore' }],
              },
            ],
          },
        ],
      }).cssRules.map(({ media, declarations }) => ({
        media,
        staggered: declarations.some(({ value }) => String(value).includes('-index')),
      }));

    expect(staggerOf('collapse')).toEqual([
      { media: NO_PREFERENCE, staggered: true },
      { media: REDUCE, staggered: false },
    ]);
    expect(staggerOf('ignore')).toEqual([{ media: '', staggered: true }]);
  });

  it('emits only the reduced outcome, unconditionally, when forced', () => {
    const config = configWith({ ...slide, reducedMotionPolicy: 'fade' });

    expect(declarationsByMedia(_generate(config, { forceReducedMotion: true }).cssRules)).toEqual([
      {
        media: '',
        declarations: [expect.objectContaining({ value: expect.stringContaining('fade 300ms') })],
      },
    ]);
    expect(
      _generate(configWith({ ...slide, reducedMotionPolicy: 'cancel' }), {
        forceReducedMotion: true,
      }).cssRules,
    ).toEqual([]);
  });

  describe('keyframe slots', () => {
    const style =
      (name: string) =>
      ({ suffix = '', ...options }: { suffix?: string }) => [
        { ...options, name: `${name}${suffix}`, keyframes: [{ opacity: 0 }, { opacity: 1 }] },
      ];
    registerEffects({
      RMMove: {
        web: style('rm-move'),
        style: style('rm-move'),
        getNames: ({ suffix = '' }: { suffix?: string }) => [`rm-move${suffix}`],
      },
      RMFade: {
        web: style('rm-fade'),
        style: style('rm-fade'),
        getNames: ({ suffix = '' }: { suffix?: string }) => [`rm-fade${suffix}`],
      },
    } as any);

    it("picks a slot free of the names of both of a position's variants", () => {
      const config: InteractConfig = {
        effects: { move: { namedEffect: { type: 'RMMove' } as any, duration: 100 } },
        interactions: [
          { key: 'a', trigger: 'viewEnter', effects: [{ effectId: 'move' }] },
          {
            key: 'a',
            trigger: 'click',
            effects: [
              {
                namedEffect: { type: 'RMFade' } as any,
                duration: 100,
                reducedMotionPolicy: 'move',
              },
            ],
          },
        ],
      };

      expect([...getKeyframeSlots(config).values()]).toEqual(['-1']);
      expect([..._generate(config).keyframes.keys()]).toEqual([
        'rm-move',
        'rm-fade-1',
        'rm-move-1',
      ]);
    });
  });
});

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
  const scrollState = (
    params: Interaction['params'],
    effects: Interaction['effects'],
    rest: Partial<Interaction> = {},
  ): Interaction => ({ key: 'header', trigger: 'scrollState', params, effects, ...rest });
  const containersOf = (cssRules: CSSRuleData[]) =>
    cssRules.filter(({ containers }) => containers).map(({ containers }) => containers);

  describe('state effects', () => {
    it('applies the state in the root container past the offset threshold', () => {
      const { cssRules, scrollStateRules, atProperty } = _generate(
        { interactions: [scrollState({ offset: 80 }, [color])] },
        options,
      );

      expect(cssRules).toContainEqual({
        key: 'header',
        media: '',
        selectorCondition: '',
        childSelector: '> :first-child',
        containers: ['--intrct-root style(--intrct-scrl-0: 1)'],
        declarations: [{ name: 'color', value: 'red' }],
      });
      // the runtime fallback still toggles the state
      expect(cssRules.some(({ states }) => states?.includes('colored'))).toBe(true);
      expect(atProperty).toContain(
        '@property --intrct-scrl-0 { syntax: "<integer>"; inherits: false; initial-value: 0; }',
      );
      expect(scrollStateRules.join('\n')).toContain(`animation-range: ${range('80px')};`);
      expect(scrollStateRules.join('\n')).not.toContain('container-type');
    });

    it('shares a threshold between interactions with the same offset and axis', () => {
      const { cssRules, scrollStateRules } = _generate(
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
        ['--intrct-root style(--intrct-scrl-0: 1)'],
        ['--intrct-root style(--intrct-scrl-0: 1)'],
        ['--intrct-root style(--intrct-scrl-1: 1)'],
      ]);
      expect(scrollStateRules.join('\n')).toContain(
        'animation-timeline: scroll(root block), scroll(root inline);',
      );
    });

    it('serializes length-percentage offsets', () => {
      const { scrollStateRules } = _generate(
        {
          interactions: [
            scrollState({ offset: { value: 10, unit: 'vh' } }, [color]),
            scrollState({ offset: { value: 15, unit: 'percentage' } }, [color]),
          ],
        },
        options,
      );

      expect(scrollStateRules.join('\n')).toContain(
        `animation-range: ${range('10vh')}, ${range('15%')};`,
      );
    });

    it('also requires the scroll direction when one is set', () => {
      const { cssRules, scrollStateRules } = _generate(
        { interactions: [scrollState({ offset: 120, direction: 'start' }, [color])] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['--intrct-root style(--intrct-scrl-0: 1) and scroll-state(scrolled: block-start)'],
      ]);
      expect(scrollStateRules).toContain(
        '@supports (container-type: scroll-state) {\n:root {\n  container-type: scroll-state;\n}\n}',
      );
    });

    it('queries only the scroll-state for a direction from the start', () => {
      const { cssRules, atProperty, scrollStateRules } = _generate(
        { interactions: [scrollState({ direction: 'end', axis: 'x' }, [color])] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        [
          '--intrct-root scroll-state(scrollable: inline-start) and scroll-state(scrolled: inline-end)',
        ],
      ]);
      expect(atProperty.join('\n')).not.toContain('--intrct-scrl');
      expect(scrollStateRules.join('\n')).not.toContain('@keyframes');
      expect(scrollStateRules[0]).toBe(
        ':root {\n  --intrct-scrl-gen: 1;\n  container-name: --intrct-root;\n}',
      );
    });

    it('nests the scroll-state container in the interaction container conditions', () => {
      const { cssRules } = _generate(
        {
          conditions: { wide: { type: 'container', predicate: 'min-width: 300px' } },
          interactions: [scrollState({ offset: 80 }, [color], { conditions: ['wide'] })],
        },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['(min-width: 300px)'],
        ['(min-width: 300px)'],
        ['(min-width: 300px)', '--intrct-root style(--intrct-scrl-0: 1)'],
      ]);
    });

    it('keeps the collapsed state of reduced motion', () => {
      const css = generate({ interactions: [scrollState({ offset: 80 }, [color])] });

      expect(css).toContain(
        '@media (prefers-reduced-motion: reduce) {\n@container --intrct-root style(--intrct-scrl-0: 1) {\n[data-interact-key="header"] > :first-child {\n  color: red;\n}\n}\n}',
      );
    });

    it.each([
      ['a one-way state action', scrollState({ offset: 80 }, [{ ...color, stateAction: 'add' }])],
      ['an element scroller', scrollState({ offset: 80, scroller: 'self' }, [color])],
      ['the nearest scroller', scrollState({ offset: 80, scroller: 'nearest' }, [color])],
    ])('leaves %s to the runtime', (_, interaction) => {
      const { cssRules, scrollStateRules, atProperty } = _generate(
        { interactions: [interaction] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([]);
      expect(cssRules.some(({ states }) => states?.includes('colored'))).toBe(true);
      expect(scrollStateRules).toEqual([]);
      expect(atProperty.join('\n')).not.toContain('intrct');
    });
  });

  describe('time effects', () => {
    it('plays the animation by a timeline trigger on the root', () => {
      const { cssRules, scrollStateRules, atProperty } = _generate(
        { interactions: [scrollState({ offset: 80 }, [slide])] },
        options,
      );

      expect(cssRules).toHaveLength(2);
      expect(cssRules[0]).toMatchObject({
        childSelector: '> :first-child',
        declarations: [{ name: '--anm-0', value: 'slide 300ms 0ms linear both 1 paused' }],
      });
      expect(cssRules.slice(1)).toEqual([
        {
          key: 'header',
          media: '',
          selectorCondition: '',
          childSelector: '> :first-child',
          supports:
            '((animation-trigger: --x play) and (animation-timeline: scroll()) and (animation-range: 0% 100%))',
          declarations: [
            { name: '--anm-0', value: 'slide 300ms 0ms linear both 1' },
            { name: '--anm-trggr-0', value: '--intrct-trgr-0 play-forwards play-backwards' },
          ],
        },
      ]);
      expect(scrollStateRules.join('\n')).toContain(
        `timeline-trigger: --intrct-trgr-0 scroll(root block) ${range('80px')};`,
      );
      expect(atProperty).toContain(
        '@property --anm-trggr-0 { syntax: "*"; inherits: false; initial-value: none; }',
      );
      // a threshold is only needed by state effects
      expect(atProperty.join('\n')).not.toContain('--intrct-scrl');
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

      expect(cssRules[1].declarations[1].value).toBe(`--intrct-trgr-0 ${actions}`);
    });

    it('leaves an animation in a scroll direction paused for the runtime', () => {
      const { cssRules, scrollStateRules, animationTriggerListsRule, atProperty } = _generate(
        { interactions: [scrollState({ offset: 120, direction: 'end' }, [slide])] },
        options,
      );

      expect(cssRules).toHaveLength(1);
      expect(cssRules[0]).toMatchObject({
        declarations: [{ name: '--anm-0', value: 'slide 300ms 0ms linear both 1 paused' }],
      });
      expect(scrollStateRules.join('\n')).not.toContain('timeline-trigger');
      expect(scrollStateRules.join('\n')).not.toContain('container-type');
      expect(animationTriggerListsRule).toBe('');
      expect(atProperty.join('\n')).not.toContain('--anm-trggr');
    });

    it('still generates the state effects of an interaction with a scroll direction', () => {
      const { cssRules } = _generate(
        { interactions: [scrollState({ offset: 120, direction: 'end' }, [slide, color])] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([
        ['--intrct-root style(--intrct-scrl-0: 1) and scroll-state(scrolled: block-end)'],
      ]);
      expect(
        cssRules.some(({ declarations }) =>
          declarations.some(({ name }) => name.startsWith('--anm-trggr')),
        ),
      ).toBe(false);
    });

    it('shares a trigger between interactions with the same offset and axis', () => {
      const { cssRules } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [slide]),
            scrollState({ offset: 80 }, [{ ...slide, key: 'logo' }]),
            scrollState({ offset: 120 }, [{ ...slide, key: 'nav' }]),
          ],
        },
        options,
      );
      const triggers = cssRules.flatMap(({ declarations }) =>
        declarations.filter(({ name }) => name === '--anm-trggr-0').map(({ value }) => value),
      );

      expect(triggers).toEqual([
        '--intrct-trgr-0 play-forwards play-backwards',
        '--intrct-trgr-0 play-forwards play-backwards',
        '--intrct-trgr-1 play-forwards play-backwards',
      ]);
    });

    it('assigns animation-trigger after the lists, which reset it', () => {
      const css = generate({ interactions: [scrollState({ offset: 80 }, [slide])] }, options);

      expect(css.indexOf('animation: var(--anm-0);')).toBeGreaterThan(-1);
      expect(css.indexOf('animation-trigger: var(--anm-trggr-0);')).toBeGreaterThan(
        css.indexOf('animation: var(--anm-0);'),
      );
      expect(css).toContain(
        '@supports (animation-trigger: --x play) {\n[data-interact-key="header"] > :first-child {\n  animation-trigger: var(--anm-trggr-0);\n}\n}',
      );
    });

    it('lists animation-trigger only on targets with triggers', () => {
      const { animationTriggerListsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [slide]),
            { key: 'card', trigger: 'hover', effects: [{ ...slide, effectId: 'hovered' }] },
          ],
        },
        options,
      );

      expect(animationTriggerListsRule).toContain('[data-interact-key="header"]');
      expect(animationTriggerListsRule).not.toContain('card');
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
      const { cssRules, scrollStateRules, animationTriggerListsRule, atProperty } = _generate(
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
      expect(cssRules.every(({ supports }) => !supports)).toBe(true);
      expect(scrollStateRules).toEqual([]);
      expect(animationTriggerListsRule).toBe('');
      expect(atProperty.join('\n')).not.toContain('trggr');
    });
  });

  describe('multiple configs', () => {
    it('suffixes the scroll-state names with the config index', () => {
      const { cssRules, scrollStateRules } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [color]),
            scrollState({ offset: 80 }, [{ ...slide, key: 'logo' }]),
          ],
        },
        { ...options, configIndex: 1 },
      );
      const css = scrollStateRules.join('\n');

      expect(containersOf(cssRules)).toEqual([['--intrct-root style(--intrct-scrl-c1-0: 1)']]);
      expect(css).toContain('--intrct-scrl-gen-c1: 1;');
      expect(css).toContain('@keyframes intrct-scrl-c1-0 {');
      expect(css).toContain('animation: var(--intrct-anm-c0, none), var(--intrct-anm-c1, none);');
      expect(
        cssRules
          .find(({ supports }) => supports)!
          .declarations.find(({ name }) => name.startsWith('--anm-trggr')),
      ).toEqual({
        name: '--anm-trggr-c1-0',
        value: '--intrct-trgr-c1-0 play-forwards play-backwards',
      });
    });
  });

  describe('scrollers other than the root', () => {
    const id = getScrollerId('#main');

    it('applies a state in the container of a scroller given by selector', () => {
      const { cssRules, scrollStateRules } = _generate(
        { interactions: [scrollState({ offset: 80, scroller: { selector: '#main' } }, [color])] },
        options,
      );
      const css = scrollStateRules.join('\n');

      expect(containersOf(cssRules)).toEqual([[`--intrct-scrlr-${id} style(--intrct-scrl-0: 1)`]]);
      expect(css).toContain(':root {\n  --intrct-scrl-gen: 1;\n}');
      expect(css).not.toContain('--intrct-root');
      expect(css).toContain(`#main {\n  container-name: --intrct-scrlr-${id};\n}`);
      expect(css).toContain('animation-timeline: scroll(self block);');
      expect(css).toContain('animation: intrct-scrl-0 auto linear;');
    });

    it('queries the container the page names, without setting it', () => {
      const { cssRules, scrollStateRules } = _generate(
        {
          interactions: [
            scrollState(
              {
                offset: 80,
                direction: 'end',
                scroller: { selector: '#main', containerName: 'main' },
              },
              [color],
            ),
          ],
        },
        options,
      );
      const css = scrollStateRules.join('\n');

      expect(containersOf(cssRules)).toEqual([
        ['main style(--intrct-scrl-0: 1) and scroll-state(scrolled: block-end)'],
      ]);
      expect(css).not.toContain('container-name');
      expect(css).not.toContain('container-type');
      expect(css).toContain('animation-timeline: scroll(self block);');
    });

    it('sets the container type of a generated container for a direction', () => {
      const { scrollStateRules } = _generate(
        {
          interactions: [
            scrollState({ direction: 'start', scroller: { selector: '#main' } }, [color]),
          ],
        },
        options,
      );

      expect(scrollStateRules).toContain(
        '@supports (container-type: scroll-state) {\n#main {\n  container-type: scroll-state;\n}\n}',
      );
    });

    it('plays an animation by a timeline trigger on the scroller', () => {
      const { cssRules, scrollStateRules } = _generate(
        { interactions: [scrollState({ offset: 80, scroller: { selector: '#main' } }, [slide])] },
        options,
      );

      expect(cssRules[1].declarations[1]).toEqual({
        name: '--anm-trggr-0',
        value: '--intrct-trgr-0 play-forwards play-backwards',
      });
      expect(scrollStateRules.join('\n')).toContain(
        `#main {\n  timeline-trigger: --intrct-trgr-0 scroll(self block) ${range('80px')};\n}`,
      );
    });

    it("doesn't share thresholds or triggers between scrollers", () => {
      const { cssRules, scrollStateRules } = _generate(
        {
          interactions: [
            scrollState({ offset: 80 }, [color, slide]),
            scrollState({ offset: 80, scroller: { selector: '#main' } }, [
              { ...color, key: 'logo' },
              { ...slide, key: 'logo' },
            ]),
            scrollState({ offset: 80, scroller: { selector: '#main' } }, [
              { ...color, key: 'nav' },
            ]),
          ],
        },
        options,
      );
      const css = scrollStateRules.join('\n');

      expect(containersOf(cssRules)).toEqual([
        ['--intrct-root style(--intrct-scrl-0: 1)'],
        [`--intrct-scrlr-${id} style(--intrct-scrl-1: 1)`],
        [`--intrct-scrlr-${id} style(--intrct-scrl-1: 1)`],
      ]);
      expect(css).toContain(`:root {\n  timeline-trigger: --intrct-trgr-0 scroll(root block)`);
      expect(css).toContain(`#main {\n  timeline-trigger: --intrct-trgr-1 scroll(self block)`);
    });

    it.each([
      ['without a direction', undefined, 'main scroll-state(scrollable: block-start)'],
      [
        'with a direction',
        'end' as const,
        'main scroll-state(scrollable: block-start) and scroll-state(scrolled: block-end)',
      ],
    ])(
      'queries only the scroll-state of a named container from the start, %s',
      (_, direction, container) => {
        const { cssRules, scrollStateRules, atProperty } = _generate(
          {
            interactions: [
              scrollState({ direction, scroller: { containerName: 'main' } }, [color]),
            ],
          },
          options,
        );

        expect(containersOf(cssRules)).toEqual([[container]]);
        expect(scrollStateRules).toEqual([':root {\n  --intrct-scrl-gen: 1;\n}']);
        expect(atProperty.join('\n')).not.toContain('intrct');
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
        scrollState({ scroller: {} as { selector: string } }, [color]),
      ],
    ])('leaves %s to the runtime', (_, interaction) => {
      const { cssRules, scrollStateRules, animationTriggerListsRule } = _generate(
        { interactions: [interaction] },
        options,
      );

      expect(containersOf(cssRules)).toEqual([]);
      expect(scrollStateRules).toEqual([]);
      expect(animationTriggerListsRule).toBe('');
    });

    it('plays an animation of a named container by a timeline trigger on its source', () => {
      const { cssRules, scrollStateRules, animationTriggerListsRule } = _generate(
        {
          interactions: [
            scrollState({ offset: 80, scroller: { containerName: 'main' } }, [
              { ...slide, key: 'logo' },
            ]),
          ],
        },
        { ...options, useFirstChild: false },
      );
      const css = scrollStateRules.join('\n');

      expect(cssRules[1].declarations[1]).toEqual({
        name: '--anm-trggr-0',
        value: '--intrct-trgr-0 play-forwards play-backwards',
      });
      expect(css).toContain(
        `[data-interact-key="header"] {\n  timeline-trigger: --intrct-trgr-0 scroll(nearest block) ${range('80px')};\n}`,
      );
      expect(css).not.toContain('container-name');
      expect(css).not.toContain('container-type');
      expect(animationTriggerListsRule).toContain('[data-interact-key="logo"]');
    });

    it('gives each source of a named container its own triggers', () => {
      const { scrollStateRules } = _generate(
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
      const css = scrollStateRules.join('\n');

      expect(css).toContain(
        `[data-interact-key="header"] {\n  timeline-trigger: --intrct-trgr-0 scroll(nearest block) ${range('80px')}, --intrct-trgr-1 scroll(nearest block) ${range('120px')};\n}`,
      );
      expect(css).toContain(
        `[data-interact-key="footer"] {\n  timeline-trigger: --intrct-trgr-2 scroll(nearest block) ${range('80px')};\n}`,
      );
    });

    it("concatenates a named container's source triggers across configs", () => {
      const { scrollStateRules } = _generate(
        { interactions: [scrollState({ scroller: { containerName: 'main' } }, [slide])] },
        { ...options, useFirstChild: false, configIndex: 1 },
      );
      const sourceId = getScrollerId('[data-interact-key="header"] ');

      expect(scrollStateRules.join('\n')).toContain(
        `timeline-trigger: var(--tmln-trgr-${sourceId}-c0, --_ scroll()), var(--tmln-trgr-${sourceId}-c1, --_ scroll());`,
      );
    });

    it("concatenates a scroller's lists across configs", () => {
      const { scrollStateRules } = _generate(
        { interactions: [scrollState({ offset: 80, scroller: { selector: '#main' } }, [color])] },
        { ...options, configIndex: 1 },
      );

      expect(scrollStateRules.join('\n')).toContain(
        `animation: var(--intrct-anm-${id}-c0, none), var(--intrct-anm-${id}-c1, none);`,
      );
    });
  });

  it('leaves the CSS of configs without scrollState unchanged', () => {
    const css = generate({
      interactions: [{ key: 'card', trigger: 'hover', effects: [slide, color] }],
    });

    expect(css).not.toContain('intrct');
    expect(css).not.toContain('trggr');
    expect(css).not.toContain('@container');
    expect(css).not.toContain('@supports');
  });
});

describe('css.generate container conditions', () => {
  it('wraps the effect rules in the effect and interaction container queries', () => {
    const css = generate(
      {
        conditions: {
          wide: { type: 'container', predicate: 'min-width: 300px' },
          sidebar: { type: 'container', predicate: 'sidebar (min-width: 200px)' },
        },
        interactions: [
          {
            key: 'card',
            trigger: 'hover',
            conditions: ['wide'],
            effects: [
              {
                effectId: 'colored',
                conditions: ['sidebar'],
                transition: { duration: 200, styleProperties: [{ name: 'color', value: 'red' }] },
              },
            ],
          },
        ],
      },
      { reducedMotionPolicy: 'ignore' },
    );

    expect(css).toContain(
      '@container sidebar (min-width: 200px) {\n@container (min-width: 300px) {\n[data-interact-key="card"] > :first-child {\n  --trns-0: color 200ms ease;\n}\n}\n}',
    );
  });

  it('wraps the view timeline of a viewProgress source', () => {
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
      containers: ['(min-width: 300px)'],
      declarations: [{ name: '--vw-tmln-0', value: '--trigger-0' }],
    });
  });
});
