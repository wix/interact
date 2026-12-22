<!-- AI: agent rules at https://wix.github.io/interact/rules/validate.md -->

# @wix/interact-validate

Schema + referential + semantic validation for `@wix/interact`'s `InteractConfig`, powered by [zod](https://zod.dev).

[![npm version](https://img.shields.io/npm/v/@wix/interact-validate.svg)](https://www.npmjs.com/package/@wix/interact-validate)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@wix/interact-validate)](https://bundlephobia.com/package/@wix/interact-validate)
[![license](https://img.shields.io/npm/l/@wix/interact-validate.svg)](https://github.com/wix/interact/blob/master/LICENSE)

## Why

`@wix/interact` configs are plain JSON — easy to author, generate, and serialize, but also easy to get subtly wrong. `@wix/interact-validate` catches those mistakes **statically**, before the config reaches the runtime:

- **Build-time / CI guardrails** — fail a build on a malformed config instead of debugging in the browser.
- **LLM-output validation** — run every agent-generated config through the validator and fix the errors before shipping.
- **Editor / tooling integration** — surface precise, path-anchored diagnostics.

It runs with no DOM and no browser, so it works identically in Node, CI, and the server.

## Install

```bash
npm install @wix/interact-validate
```

`@wix/interact` is a **peer dependency**: the config types come from there, so the validator never drifts from the runtime shape, and `namedEffect` parameters are checked against the effects registered on its `Interact` class. `zod` is a regular dependency.

## Quick start

```ts
import { validateInteractConfig } from '@wix/interact-validate';

const result = validateInteractConfig(config);
// → { valid: boolean; errors: ValidationError[] }

if (!result.valid) {
  for (const e of result.errors) {
    console.error(`[${e.severity}] ${e.code} at ${e.path.join('.')}: ${e.message}`);
  }
}
```

Or assert and narrow the type in one call:

```ts
import { assertValidInteractConfig } from '@wix/interact-validate';

assertValidInteractConfig(config); // throws InteractValidationError on failure
// `config` is now typed as InteractConfig
```

## API reference

### `validateInteractConfig(input, options?) → ValidationResult`

Validates `input` and returns every surfaced issue. Never throws.

- `valid` is `true` when no remaining issue has severity `'error'` — **warnings and info alone keep `valid: true`.**
- `errors` contains **all** issues (`'error'`, `'warning'` and `'info'`); filter on `severity` to separate them.
- Issues are sorted lexicographically by `path`.

Validation runs in two layers: a **structural** zod parse first (shape, enums, numeric bounds, "exactly one effect source", trigger/effect compatibility), then — only if that passes — **referential + semantic** checks (dangling `effectId`/`sequenceId`/`conditions`/`reducedMotionPolicy` references, unused definitions, duplicate keyframe names, media-query syntax, `namedEffect` parameters).

### `assertValidInteractConfig(input) → asserts input is InteractConfig`

Calls `validateInteractConfig` with default options and throws `InteractValidationError` when `valid` is `false`. On success it returns `void` and TypeScript narrows `input` to `InteractConfig`. (Warnings do not throw.)

### `ValidationResult`

```ts
type ValidationResult = {
  valid: boolean;
  errors: ValidationError[]; // all issues — errors, warnings and info
};
```

### `ValidationError`

```ts
type ValidationError = {
  code: string; // domain code — see the catalogue below
  message: string; // human-readable description
  path: (string | number)[]; // e.g. ['interactions', 0, 'effects', 0, 'duration']
  severity: 'error' | 'warning' | 'info';
  hint?: string; // optional remediation hint (reserved; not currently populated)
};
```

### `ValidateOptions`

```ts
type ValidateOptions = {
  strict?: boolean;
  max?: number;
  severityOverrides?: Record<string, 'error' | 'warning' | 'info' | 'off'>;
};
```

| Option              | Effect                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `strict`            | Promotes every remaining issue to `'error'` — any warning then fails the config.                                        |
| `max`               | Truncates the returned list to the first N issues (after sorting).                                                      |
| `severityOverrides` | Per-**rule-category** override (see [Severity model](#severity-model)). Keys are rule categories, not individual codes. |

### `InteractValidationError`

Thrown by `assertValidInteractConfig`. `.name` is `'InteractValidationError'`, `.message` is `'Interact config validation failed with N issue(s).'`, and `.errors` is the `ValidationError[]`.

### Exported zod schemas

For host-project schema composition, the package re-exports its schemas:

`InteractConfigSchema`, `Interaction`, `TriggerType`, `ViewEnterParams`, `PointerMoveParams`, `AnimationEndParams`, `TriggerParams`, `Effect`, `EffectRef`, `EffectSource`, `TimeEffect`, `NamedEffect`, `SequenceConfig`, `SequenceConfigRef`, `Keyframe`, `LengthPercentage`, `RangeOffset`, `Condition`.

Plus the types `InteractConfig`, `ConditionDef`, `SequenceOptionsConfig`, `InteractionDef`, `InteractionTrigger`, `Severity`, `ValidationError`, `ValidationResult`, and `ValidateOptions`.

`Interaction`, `Effect`, `EffectRef`, `SequenceConfig` and `SequenceConfigRef` accept `reducedMotionPolicy` (`'collapse'`, `'ignore'`, `'cancel'` or an effectId); `InteractConfigSchema` itself does not, matching `@wix/interact`.

```ts
import { InteractConfigSchema } from '@wix/interact-validate';
import { z } from 'zod';

const ExperienceSchema = z.object({
  version: z.string(),
  interact: InteractConfigSchema, // strict — unknown top-level keys are rejected
});
```

> `InteractConfigSchema` carries a `.transform()`, so a successful `.parse()` returns the config augmented with an internal `warnings` array (`validateInteractConfig` consumes that for you). `customEffect` and function-valued `offsetEasing` are accepted as opaque functions and not deep-validated (a function `offsetEasing` does raise the `FUNCTION_OFFSET_EASING` warning, since `generate()` cannot compile it to CSS). Interactions and effects also accept `$`-prefixed plugin fields (e.g. `$splitText`) — config routed to `Interact.use()` plugins. Their schemas use `.catchall(z.unknown())` + a key check rather than `.strict()`: `$`-prefixed fields are accepted with any value, while any non-prefixed unknown key is still rejected as `SCHEMA_UNRECOGNIZED_KEYS`. `validateInteractConfig` then checks each `$<name>` value against its registered plugin's schema — see [Plugin values](#plugin-values).

### Plugin values

`validateInteractConfig` checks every `$<name>` field against the JSON Schema of the plugin registered as `<name>` with `Interact.use()` — `options.schema`, else the plugin's own `schema` (read with `Interact.getPluginSchema(name)`). It works like `namedEffect` params, which are checked against the `schema` of the effects registered with `Interact.registerEffects()`. Validate has no knowledge of any plugin, so **register plugins before validating**:

```ts
import { Interact } from '@wix/interact';
import { splitTextPlugin } from '@wix/splittext/plugin';
import { canvasPlugin } from '@wix/interact-canvas';
import { validateInteractConfig } from '@wix/interact-validate';

Interact.use('splitText', splitTextPlugin); // carries its `$splitText` schema
Interact.use('canvas', canvasPlugin); // carries its `$canvas` schema
Interact.use('myPlugin', myPlugin, { schema: myPluginSchema }); // a plugin without its own

const { errors } = validateInteractConfig(config);
// e.g. { code: 'PLUGIN_INVALID_VALUE', path: ['interactions', 0, '$splitText', 'type'],
//        message: '`$splitText.type`: Invalid option: expected one of "chars"|…; got "letters".',
//        hint: 'A split type, or an array of them for a nested split. …' }
```

| Code                        | Severity | When                                                                                                   |
| --------------------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `PLUGIN_INVALID_VALUE`      | error    | The value does not match the schema. `hint` carries the field's schema `description`, when it has one. |
| `PLUGIN_UNKNOWN_PROPERTY`   | warning  | A property the schema does not declare (e.g. a misspelled option).                                     |
| `PLUGIN_SCHEMA_UNSUPPORTED` | warning  | The schema cannot be converted by zod's `z.fromJSONSchema` (e.g. `if`/`then`); the value is skipped.   |
| `PLUGIN_NOT_REGISTERED`     | info     | No plugin is registered under the name, so its value is not checked.                                   |

A registered plugin without a schema is not checked. Schemas are converted with zod's `z.fromJSONSchema`, so keep to the keywords it supports (see the [plugins guide](https://github.com/wix/interact/blob/master/packages/interact/docs/guides/plugins.md#plugin-value-schemas)).

### `@wix/splittext` plugin config

`validateInteractConfig` checks `$splitText` values once `splitTextPlugin` is registered (see [Plugin values](#plugin-values)). To validate `SplitTextOptions` / `SplitTextPluginConfig` on their own — including function-valued options and the multi-type `nested` rule — use the dedicated subpath (requires `@wix/splittext` as a peer for types):

```ts
import {
  SplitTextOptionsSchema,
  SplitTextPluginConfigSchema,
  validateSplitTextOptions,
  validateSplitTextPluginConfig,
} from '@wix/interact-validate/splittext';

validateSplitTextOptions({ type: ['words', 'chars'], nested: 'flatten' }); // options for splitText()
validateSplitTextPluginConfig({ container: '.title', type: 'chars', hideUntilReady: true }); // a $splitText value
```

`assertValidSplitTextOptions()` and `assertValidSplitTextPluginConfig()` throw instead of returning a result.

## Severity model

Every issue is `'error'`, `'warning'` or `'info'`. `valid` is `true` **iff** no `'error'` remains; `'info'` marks advice and expected outcomes that need no fix.

- **`strict: true`** promotes all remaining issues to `'error'`.
- **`severityOverrides`** is keyed by **rule category**. These categories can be overridden:

| Rule category            | Covers codes                                                                                                                                                             | Default severity |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| `UNUSED_DEFINITION`      | `UNUSED_EFFECT`, `UNUSED_SEQUENCE`, `UNUSED_CONDITION`                                                                                                                   | warning          |
| `UNIQUE_DEFINITION_IDS`  | `DUPLICATE_KEYFRAME_NAME`                                                                                                                                                | warning          |
| `VALID_MEDIA_QUERIES`    | `INVALID_MEDIA_QUERY`                                                                                                                                                    | error            |
| `SAME_ELEMENT_RETRIGGER` | `SAME_ELEMENT_RETRIGGER`                                                                                                                                                 | warning          |
| `HIT_AREA_SHIFT`         | `HIT_AREA_SHIFT`                                                                                                                                                         | warning          |
| `ANIMATION_END_GRAPH`    | `ANIMATION_END_SELF_REFERENCE`, `ANIMATION_END_CYCLE`                                                                                                                    | warning          |
| `ELEMENT_SELECTION`      | `LIST_ITEM_SELECTOR_WITHOUT_CONTAINER`, `REDUNDANT_SELECTOR_WITH_LIST_ITEM`                                                                                              | warning          |
| `STATE_EFFECT`           | `EMPTY_STYLE_PROPERTIES`, `STATE_REMOVE_WITHOUT_EFFECT_ID`                                                                                                               | warning          |
| `RECOMMENDED_FILL`       | `RECOMMENDED_FILL_BOTH`, `RECOMMENDED_FILL_BACKWARDS`                                                                                                                    | info             |
| `POINTER_AXIS`           | `POINTER_AXIS_IGNORED`                                                                                                                                                   | warning          |
| `CSS_PROPERTY_NAME`      | `INVALID_CSS_PROPERTY_NAME`                                                                                                                                              | warning          |
| `VIEW_INSET`             | `INVALID_INSET`                                                                                                                                                          | warning          |
| `OFFSET_EASING`          | `FUNCTION_OFFSET_EASING`                                                                                                                                                 | warning          |
| `NAMED_EFFECT_PARAMS`    | `NAMED_EFFECT_INVALID_PARAM` (error), `NAMED_EFFECT_UNKNOWN_PARAM` (warning)                                                                                             | per code         |
| `REDUCED_MOTION`         | `REDUCED_MOTION_SELF_REFERENCE`, `REDUCED_MOTION_SHADOWED_EFFECT_ID`, `REDUCED_MOTION_ANIMATION_END_SOURCE_MISMATCH` (warning), `REDUCED_MOTION_COLLAPSE_CANCELS` (info) | per code         |
| `PLUGIN_VALUES`          | `PLUGIN_INVALID_VALUE` (error), `PLUGIN_UNKNOWN_PROPERTY`, `PLUGIN_SCHEMA_UNSUPPORTED` (warning), `PLUGIN_NOT_REGISTERED` (info)                                         | per code         |

Set a category to `'off'` to drop those issues, or `'info'` / `'warning'` / `'error'` to set their severity. **All other codes** (every `SCHEMA_*`, numeric, effect-source, and referential code, including `REDUCED_MOTION_EFFECT_NOT_FOUND` and `REDUCED_MOTION_INCOMPATIBLE_EFFECT`) are not in a category and **cannot** be silenced or re-leveled via `severityOverrides` — they always emit at their built-in severity. Precedence: `'off'` first (drops the issue), then an `'info'`/`'warning'`/`'error'` override, then `strict` (forces the rest to `'error'`).

```ts
validateInteractConfig(config, {
  strict: true, // fail on warnings in CI
  severityOverrides: { UNUSED_DEFINITION: 'off' }, // …except dead-config hygiene
  max: 50,
});
```

## Rule catalogue

The single source of truth for every code the validator emits. The agent-facing copy lives at [`rules/validate.md`](https://wix.github.io/interact/rules/validate.md).

### Errors (severity: `error`)

| Code                                 | Trigger                                                                                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SCHEMA_INVALID_TYPE`                | A field has the wrong type (e.g. `interactions` missing or not an array).                                                                                                                               |
| `SCHEMA_UNRECOGNIZED_KEYS`           | Unknown keys present. Every object is strict, except that interactions and effects also accept `$`-prefixed plugin fields.                                                                              |
| `SCHEMA_INVALID_UNION`               | No union variant matched: bad `trigger`, trigger/effect mismatch, multiple inline effect sources, or `triggerType` mixed with `stateAction`.                                                            |
| `SCHEMA_INVALID_LITERAL`             | Invalid enum/literal (`fill`, `composite`, `stateAction`, `triggerType`, `RangeOffset.name`, …).                                                                                                        |
| `SCHEMA_TOO_SMALL`                   | Below a minimum (empty `key`/`predicate`, empty `keyframes`/`effects` array).                                                                                                                           |
| `SCHEMA_INVALID`                     | Catch-all for any other unclassified zod issue.                                                                                                                                                         |
| `NEGATIVE_DURATION`                  | `duration` is negative.                                                                                                                                                                                 |
| `NEGATIVE_DELAY`                     | `delay` is negative.                                                                                                                                                                                    |
| `NEGATIVE_ITERATIONS`                | `iterations` is negative (or `0`/non-integer on a scroll/pointer effect).                                                                                                                               |
| `NEGATIVE_OFFSET`                    | A sequence `offset` is negative.                                                                                                                                                                        |
| `THRESHOLD_OUT_OF_RANGE`             | `viewEnter` `params.threshold` outside `[0, 1]`.                                                                                                                                                        |
| `ITERATIONS_INFINITY_ON_SCRUB`       | `iterations: Infinity` on a `viewProgress`/`pointerMove` effect (time effects DO allow `Infinity`).                                                                                                     |
| `MULTIPLE_EFFECT_SOURCES`            | Not exactly one of `namedEffect`/`keyframeEffect`/`customEffect` (surfaces when resolving an `effectId` reference).                                                                                     |
| `MULTIPLE_TRANSITION_SOURCES`        | Not exactly one of `transition`/`transitionProperties` on a state effect.                                                                                                                               |
| `ANIMATION_END_EFFECT_NOT_FOUND`     | `animationEnd` `params.effectId` references a missing effect.                                                                                                                                           |
| `SEQUENCE_ID_NOT_FOUND`              | `sequenceId` references a key absent from `config.sequences`.                                                                                                                                           |
| `CONDITION_NOT_FOUND`                | A `conditions[]` entry references a key absent from `config.conditions`.                                                                                                                                |
| `INTERACTION_EMPTY`                  | An interaction has neither `effects` nor `sequences`.                                                                                                                                                   |
| `INVALID_MEDIA_QUERY`                | A `media` condition's `predicate` fails static syntax validation. (`VALID_MEDIA_QUERIES` category.)                                                                                                     |
| `NAMED_EFFECT_INVALID_PARAM`         | A `namedEffect` param doesn't match its registered schema (type, enum values, min/max, length/angle format). (`NAMED_EFFECT_PARAMS` category.)                                                          |
| `PLUGIN_INVALID_VALUE`               | A `$<name>` value does not match its registered plugin's schema. (`PLUGIN_VALUES` category; see [Plugin values](#plugin-values).)                                                                       |
| `REDUCED_MOTION_EFFECT_NOT_FOUND`    | An effect's `reducedMotionPolicy` names an effectId absent from `config.effects`. A warning instead on an interaction or sequence, whose effects then collapse.                                         |
| `REDUCED_MOTION_INCOMPATIBLE_EFFECT` | An effect's own `reducedMotionPolicy` names an effect of another kind (time, scrub or state), so it collapses instead. A warning instead when the policy is inherited from the interaction or sequence. |

`REDUCED_MOTION_EFFECT_NOT_FOUND` and `REDUCED_MOTION_INCOMPATIBLE_EFFECT` are not in a rule category, so `severityOverrides` can't change them.

#### Checking `namedEffect` params

`NAMED_EFFECT_PARAMS` reads the `schema` of the effect registered on `Interact` from the `@wix/interact` peer under the param's `type`, so register presets in the validating process first:

```ts
import { Interact } from '@wix/interact';
import * as presets from '@wix/motion-presets';
import { validateInteractConfig } from '@wix/interact-validate';

Interact.registerEffects(presets);
const result = validateInteractConfig(config);
```

A `type` that isn't registered is not reported, and its params aren't checked. Only a registered effect's invalid or unknown params are.

### Warnings (severity: `warning`)

These encode statically-detectable authoring pitfalls from the trigger rule files. Each, except `EFFECT_ID_NOT_FOUND`, belongs to a [rule category](#severity-model), so set the category to `'off'` to silence it or `'error'` to make it fail `valid`.

| Code                                           | Trigger                                                                                                                                                                                             | Rule category            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `EFFECT_ID_NOT_FOUND`                          | `effectId` references a key absent from `config.effects`.                                                                                                                                           | —                        |
| `UNUSED_EFFECT`                                | A `config.effects` entry is never referenced. An effect named only by a `reducedMotionPolicy` counts as referenced.                                                                                 | `UNUSED_DEFINITION`      |
| `UNUSED_SEQUENCE`                              | A `config.sequences` entry is never referenced.                                                                                                                                                     | `UNUSED_DEFINITION`      |
| `UNUSED_CONDITION`                             | A `config.conditions` entry is never referenced.                                                                                                                                                    | `UNUSED_DEFINITION`      |
| `DUPLICATE_KEYFRAME_NAME`                      | A `keyframeEffect.name` is reused across effects.                                                                                                                                                   | `UNIQUE_DEFINITION_IDS`  |
| `SAME_ELEMENT_RETRIGGER`                       | `viewEnter` with a non-`once` `triggerType` on the same source+target element.                                                                                                                      | `SAME_ELEMENT_RETRIGGER` |
| `HIT_AREA_SHIFT`                               | A `keyframeEffect` with a `translate`/`scale`/`matrix` transform on the same source+target element, for `hover`, `click`, `interest`, `activate`, or `pointerMove` with explicit `hitArea: 'self'`. | `HIT_AREA_SHIFT`         |
| `ANIMATION_END_SELF_REFERENCE`                 | An `animationEnd` interaction waits on an effect it also produces (never starts).                                                                                                                   | `ANIMATION_END_GRAPH`    |
| `ANIMATION_END_CYCLE`                          | A cycle of `animationEnd` interactions wait on each other, so none of them starts.                                                                                                                  | `ANIMATION_END_GRAPH`    |
| `NAMED_EFFECT_UNKNOWN_PARAM`                   | A `namedEffect` param that the registered effect's schema doesn't declare.                                                                                                                          | `NAMED_EFFECT_PARAMS`    |
| `REDUCED_MOTION_SELF_REFERENCE`                | A `reducedMotionPolicy` names the effect itself, which is the same as `'ignore'`.                                                                                                                   | `REDUCED_MOTION`         |
| `REDUCED_MOTION_SHADOWED_EFFECT_ID`            | A `config.effects` key is `'collapse'`, `'ignore'` or `'cancel'`, so no policy can name it.                                                                                                         | `REDUCED_MOTION`         |
| `REDUCED_MOTION_ANIMATION_END_SOURCE_MISMATCH` | An effect that triggers `animationEnd` interactions resolves a different policy where it's used than in its definition, which is what those interactions follow.                                    | `REDUCED_MOTION`         |
| `LIST_ITEM_SELECTOR_WITHOUT_CONTAINER`         | `listItemSelector` present without `listContainer` (inert).                                                                                                                                         | `ELEMENT_SELECTION`      |
| `REDUNDANT_SELECTOR_WITH_LIST_ITEM`            | `selector` ignored when `listContainer` + `listItemSelector` are both present.                                                                                                                      | `ELEMENT_SELECTION`      |
| `EMPTY_STYLE_PROPERTIES`                       | A state effect's `transition.styleProperties` / `transitionProperties` is `[]` (toggles nothing).                                                                                                   | `STATE_EFFECT`           |
| `STATE_REMOVE_WITHOUT_EFFECT_ID`               | `stateAction: 'remove'` with no `effectId` to pair with a matching `'add'`.                                                                                                                         | `STATE_EFFECT`           |
| `POINTER_AXIS_IGNORED`                         | `pointerMove` `params.axis` on a `namedEffect`, function `customEffect`, or `x`/`y`-grouped value stops (axis only applies to `keyframeEffect` and flat `customEffect` value stops).                | `POINTER_AXIS`           |
| `INVALID_CSS_PROPERTY_NAME`                    | A keyframe or state-effect property name is neither camelCase nor kebab-case (both are accepted).                                                                                                   | `CSS_PROPERTY_NAME`      |
| `INVALID_INSET`                                | `viewEnter` `params.inset` is not 1–4 CSS lengths/percentages.                                                                                                                                      | `VIEW_INSET`             |
| `FUNCTION_OFFSET_EASING`                       | A sequence's `offsetEasing` is a function, so `generate()` omits that sequence from the generated CSS.                                                                                              | `OFFSET_EASING`          |
| `PLUGIN_UNKNOWN_PROPERTY`                      | A `$<name>` value has a property its registered plugin's schema does not declare.                                                                                                                   | `PLUGIN_VALUES`          |
| `PLUGIN_SCHEMA_UNSUPPORTED`                    | A registered plugin's schema cannot be converted by `z.fromJSONSchema`, so its values are not checked.                                                                                              | `PLUGIN_VALUES`          |

### Info (severity: `info`)

Advice, or an outcome worth knowing about. Info never fails `valid` unless `strict` or an override raises it.

| Code                              | Trigger                                                                                                                                     | Rule category      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `RECOMMENDED_FILL_BOTH`           | A scrubbed (`viewProgress`/`pointerMove`) or toggling (`alternate`/`repeat`/`state`) effect omits `fill: 'both'`.                           | `RECOMMENDED_FILL` |
| `RECOMMENDED_FILL_BACKWARDS`      | A `viewEnter` + `once` named/keyframe effect targeting another element or using a same-element delay omits `fill: 'backwards'` or `'both'`. | `RECOMMENDED_FILL` |
| `REDUCED_MOTION_COLLAPSE_CANCELS` | An effect with an explicit or inherited policy collapses, but is scroll/pointer driven or looping, so reduced motion cancels it instead.    | `REDUCED_MOTION`   |
| `PLUGIN_NOT_REGISTERED`           | A `$<name>` field has no plugin registered under `<name>`, so its value is not checked.                                                     | `PLUGIN_VALUES`    |

## Usage recipes

### CI check script

```ts
// scripts/validate-config.ts
import { validateInteractConfig } from '@wix/interact-validate';
import config from '../src/interact.config.json';

const { valid, errors } = validateInteractConfig(config, { strict: true });
for (const e of errors) {
  console.error(`[${e.severity}] ${e.code} at ${e.path.join('.')}: ${e.message}`);
}
process.exit(valid ? 0 : 1);
```

### Build-time gate

```ts
import { assertValidInteractConfig } from '@wix/interact-validate';

// throws and aborts the build if the config is invalid
assertValidInteractConfig(config);
const css = generate(config);
```

### Validating LLM output

```ts
const config = JSON.parse(modelOutput);
const { valid, errors } = validateInteractConfig(config);
if (!valid) {
  // feed `errors` back to the model to repair, or reject the output
}
```

### Composing with the exported schemas

```ts
import { InteractConfigSchema } from '@wix/interact-validate';
import { z } from 'zod';

const DocumentSchema = z.object({
  meta: z.object({ id: z.string() }),
  interact: InteractConfigSchema,
});
```

## Relationship to `@wix/interact`

- `@wix/interact` is a **peer dependency** (`^2.8.8`); install it alongside this package. `@wix/splittext` (`^0.2.1`) is an optional peer, needed only for the `@wix/interact-validate/splittext` subpath.
- All config **types** come from `@wix/interact` and are re-exported here — the zod schemas are kept in lockstep with those types by `type-parity.spec.ts`, a compile-time drift guard.
- At runtime the validator reads only the `Interact` effects registry from `@wix/interact`, to check `namedEffect` params (see [Checking `namedEffect` params](#checking-namedeffect-params)). The dependency goes one way: `@wix/interact` never imports the validator, so `zod` stays out of its bundles. Keep the validator out of shipped browser code; run it in CI, at build time or on the server.

## Links

- [`@wix/interact` README](https://github.com/wix/interact/blob/master/packages/interact/README.md)
- [Agent rules — `rules/validate.md`](https://wix.github.io/interact/rules/validate.md)
- [Docs site](https://wix.github.io/interact/)
- [llms.txt](https://wix.github.io/interact/llms.txt) · [llms-full.txt](https://wix.github.io/interact/llms-full.txt)

## License

[MIT](https://github.com/wix/interact/blob/master/LICENSE)
