import { describe, expect, it } from 'vitest';
import { Interact } from '@wix/interact';
import { validateInteractConfig } from '../../src';

const noop = () => {};

const shineSchema = {
  type: 'object',
  required: ['container'],
  additionalProperties: false,
  properties: {
    container: { type: 'string', minLength: 1, description: 'Selector of the element to shine.' },
    strength: { type: 'number', minimum: 0, maximum: 1 },
    mode: {
      anyOf: [
        { enum: ['soft', 'hard'] },
        { type: 'array', minItems: 1, items: { enum: ['soft', 'hard'] } },
      ],
      description: 'A mode, or a list of them.',
    },
    offset: { type: 'object', properties: { x: { type: 'number' } } },
  },
};

// carries its schema, like a shipped plugin
Interact.use('shine', Object.assign(noop, { schema: shineSchema }));
// gets its schema from the registration options
Interact.use('glow', () => {}, {
  schema: { type: 'object', properties: { on: { type: 'boolean' } } },
});
// no schema: not checked
Interact.use('loose', () => {});
// a schema zod cannot convert
Interact.use('conditional', () => {}, {
  schema: { type: 'object', if: { required: ['a'] }, then: { required: ['b'] } },
});

const effect = { keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }] }, duration: 300 };

const configWith = (fields: Record<string, unknown>) => ({
  interactions: [{ key: 'hero', trigger: 'click', ...fields, effects: [effect] }],
});

const pluginIssues = (config: unknown) =>
  validateInteractConfig(config).errors.filter((e) => e.code.startsWith('PLUGIN_'));

describe('pluginFields', () => {
  it('accepts values that match the plugin schema', () => {
    expect(
      pluginIssues(
        configWith({
          $shine: { container: '.title', strength: 0.5, mode: ['soft'], offset: { x: 2, y: 1 } },
          $glow: { on: true },
          $loose: 'anything',
        }),
      ),
    ).toEqual([]);
  });

  it('errors (PLUGIN_INVALID_VALUE) on a value that does not match, with the field description as hint', () => {
    const config = configWith({ $shine: { container: '', strength: 2 } });

    expect(validateInteractConfig(config).valid).toBe(false);
    expect(pluginIssues(config)).toEqual([
      {
        code: 'PLUGIN_INVALID_VALUE',
        severity: 'error',
        path: ['interactions', 0, '$shine', 'container'],
        message: expect.stringMatching(/^`\$shine\.container`: .*; got ""\.$/),
        hint: 'Selector of the element to shine.',
      },
      {
        code: 'PLUGIN_INVALID_VALUE',
        severity: 'error',
        path: ['interactions', 0, '$shine', 'strength'],
        message: expect.stringMatching(/^`\$shine\.strength`: .*<=1; got 2\.$/),
      },
    ]);
  });

  it('reports a missing required property as required', () => {
    expect(pluginIssues(configWith({ $shine: {} }))).toEqual([
      expect.objectContaining({
        code: 'PLUGIN_INVALID_VALUE',
        path: ['interactions', 0, '$shine', 'container'],
        message: '`$shine.container` is required (expected string).',
      }),
    ]);
  });

  it('reports the closest anyOf branch, not a bare "Invalid input"', () => {
    const [arrayItem] = pluginIssues(
      configWith({ $shine: { container: '.t', mode: ['soft', 'x'] } }),
    );
    expect(arrayItem.path).toEqual(['interactions', 0, '$shine', 'mode', 1]);
    expect(arrayItem.message).toContain('expected one of "soft"|"hard"');

    const [scalar] = pluginIssues(configWith({ $shine: { container: '.t', mode: 'x' } }));
    expect(scalar.path).toEqual(['interactions', 0, '$shine', 'mode']);
    expect(scalar.message).toContain('expected one of "soft"|"hard"');
    expect(scalar.hint).toBe('A mode, or a list of them.');
  });

  it('warns (PLUGIN_UNKNOWN_PROPERTY) on a property the schema does not declare', () => {
    const config = configWith({ $shine: { container: '.t', strenght: 1 } });

    expect(validateInteractConfig(config).valid).toBe(true);
    expect(pluginIssues(config)).toEqual([
      {
        code: 'PLUGIN_UNKNOWN_PROPERTY',
        severity: 'warning',
        path: ['interactions', 0, '$shine', 'strenght'],
        message:
          "'strenght' is not a property of `$shine` (expected one of container, strength, mode, offset).",
      },
    ]);
  });

  it('uses the schema passed to Interact.use()', () => {
    expect(pluginIssues(configWith({ $glow: { on: 'yes' } }))).toEqual([
      expect.objectContaining({
        code: 'PLUGIN_INVALID_VALUE',
        path: ['interactions', 0, '$glow', 'on'],
      }),
    ]);
  });

  it('reports a field of an unregistered plugin as info (PLUGIN_NOT_REGISTERED)', () => {
    const config = configWith({ $sparkle: { anything: true } });

    expect(validateInteractConfig(config).valid).toBe(true);
    expect(pluginIssues(config)).toEqual([
      {
        code: 'PLUGIN_NOT_REGISTERED',
        severity: 'info',
        path: ['interactions', 0, '$sparkle'],
        message: expect.stringContaining("Interact.use('sparkle', plugin)"),
      },
    ]);
  });

  it('warns (PLUGIN_SCHEMA_UNSUPPORTED) when the schema cannot be converted, and skips the value', () => {
    expect(pluginIssues(configWith({ $conditional: { a: 1 } }))).toEqual([
      expect.objectContaining({
        code: 'PLUGIN_SCHEMA_UNSUPPORTED',
        severity: 'warning',
        path: ['interactions', 0, '$conditional'],
      }),
    ]);
  });

  it('checks plugin fields on inline, registry and sequence effects', () => {
    const bad = { container: 7 };
    const config = {
      effects: { shared: { ...effect, $shine: bad } },
      sequences: { intro: { effects: [{ ...effect, $shine: bad }] } },
      interactions: [
        {
          key: 'hero',
          trigger: 'click',
          effects: [{ ...effect, $shine: bad }, { effectId: 'shared' }],
          sequences: [{ sequenceId: 'intro' }, { effects: [{ ...effect, $shine: bad }] }],
        },
      ],
    };

    expect(pluginIssues(config).map(({ path }) => path)).toEqual([
      ['effects', 'shared', '$shine', 'container'],
      ['interactions', 0, 'effects', 0, '$shine', 'container'],
      ['interactions', 0, 'sequences', 1, 'effects', 0, '$shine', 'container'],
      ['sequences', 'intro', 'effects', 0, '$shine', 'container'],
    ]);
  });

  it('turns off with severityOverrides.PLUGIN_VALUES', () => {
    const result = validateInteractConfig(configWith({ $shine: { container: 1 }, $sparkle: 1 }), {
      severityOverrides: { PLUGIN_VALUES: 'off' },
    });

    expect(result.errors.filter((e) => e.code.startsWith('PLUGIN_'))).toEqual([]);
    expect(result.valid).toBe(true);
  });
});
