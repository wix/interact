# Validation Rules for @wix/interact-validate

Rules for using `@wix/interact-validate` — validate an `InteractConfig` before it reaches the runtime.

`@wix/interact-validate` is a standalone, zod-powered validator for the `@wix/interact` `InteractConfig` shape. It runs **statically** (no DOM, no browser, no runtime), so it is safe in build tools, CI, and server-side code. It is a separate package from `@wix/interact` and declares `@wix/interact` as a peer dependency — its config types come from there, so the two never drift. At runtime it reads only `Interact`'s effects registry, to check `namedEffect` params against presets registered in the same process (see [Limitations](#limitations--what-is-not-checked)).

## Table of Contents

- [When to validate](#when-to-validate)
- [API](#api)
  - [validateInteractConfig](#validateinteractconfig)
  - [assertValidInteractConfig](#assertvalidinteractconfig)
  - [ValidateOptions](#validateoptions)
  - [ValidationError shape](#validationerror-shape)
  - [InteractValidationError](#interactvalidationerror)
- [Severity, strict, and overrides](#severity-strict-and-overrides)
- [Error-code catalogue](#error-code-catalogue)
- [Zod schema exports](#zod-schema-exports)
- [Generation guidance for agents](#generation-guidance-for-agents)
- [Limitations — what is NOT checked](#limitations--what-is-not-checked)

---

## When to validate

- **In CI / at build time** — gate a build on a clean config.
- **Before `Interact.create()` / `generate()`** — fail fast on a malformed config instead of debugging at runtime.
- **After validation, for static site output** — run `generate(config, { useFirstChild })` in the build step and embed the CSS in the HTML (`<style>` or linked `.css` in `<head>`, or `blocking="render"` at start of `<body>`). Validation alone does not produce styles.
- **On LLM-generated configs** — run the validator on any config an agent produces and fix every `error` (ideally every `warning`) before emitting it.

---

## API

Two functions cover most use. Import from the package root — there is no subpath:

```ts
import { validateInteractConfig, assertValidInteractConfig } from '@wix/interact-validate';
```

### validateInteractConfig

```ts
const result = validateInteractConfig(config, options?);
// → { valid: boolean; errors: ValidationError[] }

if (!result.valid) {
  for (const e of result.errors) {
    console.warn(`[${e.severity}] ${e.code}: ${e.message} (at ${e.path.join('.')})`);
  }
}
```

**Rules:**

- `valid` is `true` when no remaining issue has severity `'error'`. **Warnings alone do not make `valid: false`.**
- `errors` holds **all** surfaced issues — `'error'`, `'warning'` and `'info'` severities. Filter on `severity` to separate them.
- Issues are sorted lexicographically by `path`.
- Validation runs in two layers: a **structural** zod parse first (produces `SCHEMA_*` and numeric/threshold codes); if that succeeds, **referential + semantic** checks run (dangling references, unused definitions, duplicate keyframe names, media-query syntax, and the rule-derived semantic warnings — same-element re-trigger, hit-area shift, `animationEnd` graph cycles, element-selection coherence, `fill`/`inset` nudges, CSS property names that are neither camelCase nor kebab-case, sequence easings that cannot be compiled to CSS, `namedEffect` params of registered presets, reduced-motion policies). If the structural parse fails, the semantic layer is skipped.

### assertValidInteractConfig

```ts
assertValidInteractConfig(config); // asserts: input is InteractConfig — throws on failure
```

**Rules:**

- Throws `InteractValidationError` when `valid` is `false` (i.e. at least one `'error'`). Warnings alone do not throw.
- After it returns, TypeScript narrows the argument to `InteractConfig`.
- It calls `validateInteractConfig` with default options (no `strict`/`max`/overrides). For custom options, call `validateInteractConfig` directly and inspect `result.valid`.

### ValidateOptions

```ts
type ValidateOptions = {
  strict?: boolean;
  max?: number;
  severityOverrides?: Record<string, 'error' | 'warning' | 'info' | 'off'>;
};
```

| Option              | Effect                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `strict`            | Promotes every remaining issue to `'error'`. Use in CI to fail on warnings too.                          |
| `max`               | Truncates the returned list to the first N issues (after sorting). Useful for inline diagnostics.        |
| `severityOverrides` | Per-**rule-category** severity override. Keys are rule-category codes (see below), not individual codes. |

### ValidationError shape

```ts
type ValidationError = {
  code: string; // domain code — see catalogue below
  message: string; // human-readable description
  path: (string | number)[]; // path to the offending value, e.g. ['interactions', 0, 'effects', 0]
  severity: 'error' | 'warning' | 'info';
  hint?: string; // optional remediation hint (reserved; not currently populated)
};
```

### InteractValidationError

```ts
import { InteractValidationError } from '@wix/interact-validate';

try {
  assertValidInteractConfig(untrusted);
} catch (err) {
  if (err instanceof InteractValidationError) {
    console.error(err.errors); // ValidationError[]
  }
}
```

**Rules:**

- `.name` is `'InteractValidationError'`.
- `.message` is `'Interact config validation failed with N issue(s).'`
- `.errors` is the same array `validateInteractConfig` would return.

---

## Severity, strict, and overrides

Severity is one of `'error' | 'warning' | 'info'`. Only `'error'` makes `valid` false; `'info'` marks hints. There are exactly two levers:

1. **`strict: true`** — promotes all remaining issues to `'error'`, so any warning fails the config.
2. **`severityOverrides`** — keyed by **rule category**, not by individual code. Only the following categories are registered and overridable:

| Rule category            | Covers codes                                                                                                                                                   | Default severity |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `UNUSED_DEFINITION`      | `UNUSED_EFFECT`, `UNUSED_SEQUENCE`, `UNUSED_CONDITION`                                                                                                         | warning          |
| `UNIQUE_DEFINITION_IDS`  | `DUPLICATE_KEYFRAME_NAME`                                                                                                                                      | warning          |
| `VALID_MEDIA_QUERIES`    | `INVALID_MEDIA_QUERY`                                                                                                                                          | error            |
| `SAME_ELEMENT_RETRIGGER` | `SAME_ELEMENT_RETRIGGER`                                                                                                                                       | warning          |
| `HIT_AREA_SHIFT`         | `HIT_AREA_SHIFT`                                                                                                                                               | warning          |
| `ANIMATION_END_GRAPH`    | `ANIMATION_END_SELF_REFERENCE`, `ANIMATION_END_CYCLE`                                                                                                          | warning          |
| `ELEMENT_SELECTION`      | `LIST_ITEM_SELECTOR_WITHOUT_CONTAINER`, `REDUNDANT_SELECTOR_WITH_LIST_ITEM`                                                                                    | warning          |
| `STATE_EFFECT`           | `EMPTY_STYLE_PROPERTIES`, `STATE_REMOVE_WITHOUT_EFFECT_ID`                                                                                                     | warning          |
| `RECOMMENDED_FILL`       | `RECOMMENDED_FILL_BOTH`, `RECOMMENDED_FILL_BACKWARDS`                                                                                                          | info             |
| `POINTER_AXIS`           | `POINTER_AXIS_IGNORED`                                                                                                                                         | warning          |
| `CSS_PROPERTY_NAME`      | `INVALID_CSS_PROPERTY_NAME`                                                                                                                                    | warning          |
| `VIEW_INSET`             | `INVALID_INSET`                                                                                                                                                | warning          |
| `OFFSET_EASING`          | `FUNCTION_OFFSET_EASING`                                                                                                                                       | warning          |
| `NAMED_EFFECT_PARAMS`    | `NAMED_EFFECT_INVALID_PARAM` (error), `NAMED_EFFECT_UNKNOWN_PARAM`                                                                                             | warning          |
| `REDUCED_MOTION`         | `REDUCED_MOTION_SELF_REFERENCE`, `REDUCED_MOTION_SHADOWED_EFFECT_ID`, `REDUCED_MOTION_ANIMATION_END_SOURCE_MISMATCH`, `REDUCED_MOTION_COLLAPSE_CANCELS` (info) | warning          |
| `SCROLL_STATE`           | `SCROLL_STATE_NAME_ONLY_OFFSET`                                                                                                                                | info             |

For each category, set `'off'` to drop those issues entirely, `'info'` / `'warning'` / `'error'` to set their severity:

```ts
validateInteractConfig(config, {
  severityOverrides: {
    UNUSED_DEFINITION: 'off', // silence dead-config hygiene warnings
    VALID_MEDIA_QUERIES: 'warning', // demote bad media-query syntax from error to warning
  },
});
```

**Important:** all other codes (every `SCHEMA_*`, numeric, effect-source, and referential code) are **not** in a rule category and therefore **cannot** be silenced or re-leveled via `severityOverrides`. They are always emitted at their built-in severity (and promoted by `strict`). Precedence: `'off'` is applied first (the issue is dropped), then any `'info'`/`'warning'`/`'error'` override, then `strict` (which forces everything that remains to `'error'`).

---

## Error-code catalogue

This is the authoritative list of every code the validator emits today. Codes not listed here are not produced.

### Structural / schema errors (severity: error)

| Code                       | What it flags                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SCHEMA_INVALID_TYPE`      | A field has the wrong type (e.g. `interactions` missing or not an array).                                                                                                                        |
| `SCHEMA_UNRECOGNIZED_KEYS` | Unknown keys are present — every object is `.strict()`.                                                                                                                                          |
| `SCHEMA_INVALID_UNION`     | A value matches no variant of a union. Covers a bad `trigger`, a trigger/effect mismatch, an effect defining more than one source inline, and an effect mixing `triggerType` with `stateAction`. |
| `SCHEMA_INVALID_LITERAL`   | An invalid enum/literal value (e.g. an unknown `fill`, `composite`, `stateAction`, `triggerType`, or `RangeOffset.name`).                                                                        |
| `SCHEMA_TOO_SMALL`         | Below a minimum bound (e.g. empty `key`, empty `predicate`, empty `keyframes`/`effects` array).                                                                                                  |
| `SCHEMA_INVALID`           | Catch-all for any other unclassified zod issue.                                                                                                                                                  |

### Numeric-bound errors (severity: error)

| Code                           | What it flags                                                                                                                                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEGATIVE_DURATION`            | `duration` is negative.                                                                                                                                                                                               |
| `NEGATIVE_DELAY`               | `delay` is negative.                                                                                                                                                                                                  |
| `NEGATIVE_ITERATIONS`          | `iterations` is negative (or, on scroll/pointer effects, `0` / non-integer).                                                                                                                                          |
| `NEGATIVE_OFFSET`              | A sequence `offset`, or a `scrollState` `params.offset` (a number or a `{ value, unit }` with a negative `value`), is negative.                                                                                       |
| `THRESHOLD_OUT_OF_RANGE`       | `viewEnter` `params.threshold` is outside `[0, 1]`.                                                                                                                                                                   |
| `ITERATIONS_INFINITY_ON_SCRUB` | `iterations: Infinity` on a `viewProgress` / `pointerMove` effect. Scrubbed effects are progress-driven, so an infinite count is invalid. (Time-based effects DO allow `Infinity`, and `0` is treated as `Infinity`.) |

### Effect-source errors (severity: error)

| Code                          | What it flags                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MULTIPLE_EFFECT_SOURCES`     | An effect does not define **exactly one** of `namedEffect` / `keyframeEffect` / `customEffect` (or, after merging an `effectId` reference with its registry effect, ends up with zero or more than one source). Inline effects that violate this surface as `SCHEMA_INVALID_UNION`; this code surfaces specifically when resolving an `effectId` reference. |
| `MULTIPLE_TRANSITION_SOURCES` | A state effect does not define **exactly one** of `transition` / `transitionProperties`. Primarily surfaces when using the exported `StateEffect` schemas directly in host composition.                                                                                                                                                                     |

### Referential errors (severity: error)

| Code                                 | What it flags                                                                                                                                                                                                                                                                                                    |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ANIMATION_END_EFFECT_NOT_FOUND`     | An `animationEnd` interaction's `params.effectId` references a missing effect.                                                                                                                                                                                                                                   |
| `SEQUENCE_ID_NOT_FOUND`              | A `sequenceId` references a key absent from `config.sequences`.                                                                                                                                                                                                                                                  |
| `CONDITION_NOT_FOUND`                | A `conditions[]` entry references a key absent from `config.conditions`.                                                                                                                                                                                                                                         |
| `REDUCED_MOTION_EFFECT_NOT_FOUND`    | An effect's `reducedMotionPolicy` names an effectId absent from `config.effects`. On an interaction or sequence it is a **warning** instead — the effects inheriting it collapse.                                                                                                                                |
| `REDUCED_MOTION_INCOMPATIBLE_EFFECT` | An effect's `reducedMotionPolicy` names an effect of another kind (time / scroll-or-pointer-driven / state). When inherited from an interaction or sequence it is a **warning** instead — the effect collapses. An effect of a `config.sequences` entry is reported on each sequence reference it inherits from. |

### Other structural errors (severity: error)

| Code                  | What it flags                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INTERACTION_EMPTY`   | An interaction has neither `effects` nor `sequences`. (`viewProgress`/`pointerMove` require a non-empty `effects` array and instead surface `SCHEMA_TOO_SMALL`.)                    |
| `INVALID_MEDIA_QUERY` | A `media` condition's `predicate` fails static media-query syntax validation (balanced parentheses + allowed characters). Belongs to the `VALID_MEDIA_QUERIES` rule category.       |
| `ANIMATION_END_CYCLE` | A cycle of `animationEnd` interactions wait on each other's effects → deadlock; none can start. Belongs to the `ANIMATION_END_GRAPH` rule category (so it can be demoted/silenced). |

### `scrollState` params

A `scrollState` interaction takes time effects, state effects and sequences, like `hover`. Its `params` (see [scrollstate.md](https://wix.github.io/interact/rules/scrollstate.md)) are checked as follows:

- `offset` is a number of pixels or a `LengthPercentage` (`{ value, unit }` with `px`, `em`, `rem`, `vh`, `vw`, `vmin`, `vmax` or `percentage`). A negative value is `NEGATIVE_OFFSET`. Other units, including CSS strings, are rejected.
- `direction` is `'end'` or `'start'`, and `axis` is `'y'` or `'x'`.
- `scroller` is `'root'`, `'self'`, `'nearest'`, or an object with a non-empty `scrollerSelector`, `containerName`, or both. An empty object, an unknown key or an unknown keyword is `SCHEMA_INVALID_UNION`; an empty string is `SCHEMA_TOO_SMALL`.

### Best-practice warnings (severity: warning)

| Code                      | What it flags                                                                | Rule category           |
| ------------------------- | ---------------------------------------------------------------------------- | ----------------------- |
| `UNUSED_EFFECT`           | A `config.effects` entry is defined but never referenced by any interaction. | `UNUSED_DEFINITION`     |
| `UNUSED_SEQUENCE`         | A `config.sequences` entry is defined but never referenced.                  | `UNUSED_DEFINITION`     |
| `UNUSED_CONDITION`        | A `config.conditions` entry is defined but never referenced.                 | `UNUSED_DEFINITION`     |
| `DUPLICATE_KEYFRAME_NAME` | A `keyframeEffect.name` is reused across effects in the same config.         | `UNIQUE_DEFINITION_IDS` |
| `EFFECT_ID_NOT_FOUND`     | An effect's `effectId` references a key absent from `config.effects`.        | —                       |

### Rule-derived semantic warnings (severity: warning)

Statically-detectable authoring pitfalls lifted from the trigger rule files. Each belongs to its own rule category, so `severityOverrides` can silence (`'off'`) or escalate (`'error'`) it. `strict: true` promotes all of these to `error`.

| Code                                           | What it flags                                                                                                                                                                                                                                             | Rule category            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `SAME_ELEMENT_RETRIGGER`                       | `viewEnter` with `triggerType` `repeat`/`alternate`/`state` on the same source+target element (re-trigger loop).                                                                                                                                          | `SAME_ELEMENT_RETRIGGER` |
| `HIT_AREA_SHIFT`                               | `hover`/`click`/`interest`/`activate` (or `pointerMove` with an explicit `hitArea: 'self'`) `keyframeEffect` with a `translate`/`scale`/`matrix` transform on the same source+target element.                                                             | `HIT_AREA_SHIFT`         |
| `ANIMATION_END_SELF_REFERENCE`                 | An `animationEnd` interaction waits for an effect it also produces → it can never start.                                                                                                                                                                  | `ANIMATION_END_GRAPH`    |
| `LIST_ITEM_SELECTOR_WITHOUT_CONTAINER`         | `listItemSelector` present without `listContainer` (inert) — on an interaction or an effect.                                                                                                                                                              | `ELEMENT_SELECTION`      |
| `REDUNDANT_SELECTOR_WITH_LIST_ITEM`            | `selector` is ignored when both `listContainer` and `listItemSelector` are present.                                                                                                                                                                       | `ELEMENT_SELECTION`      |
| `EMPTY_STYLE_PROPERTIES`                       | A state effect's `transition.styleProperties` / `transitionProperties` is `[]` (toggles nothing).                                                                                                                                                         | `STATE_EFFECT`           |
| `STATE_REMOVE_WITHOUT_EFFECT_ID`               | `stateAction: 'remove'` with no `effectId` to pair with a matching `'add'`.                                                                                                                                                                               | `STATE_EFFECT`           |
| `RECOMMENDED_FILL_BOTH` (info)                 | A scrubbed (`viewProgress`/`pointerMove`) or toggling (`alternate`/`repeat`/`state`) effect omits `fill: 'both'`. A `scrollState` time effect outside a sequence counts as `alternate` by default.                                                        | `RECOMMENDED_FILL`       |
| `RECOMMENDED_FILL_BACKWARDS` (info)            | A `viewEnter` + `once` named/keyframe effect omits `fill: 'backwards'` or `'both'`.                                                                                                                                                                       | `RECOMMENDED_FILL`       |
| `POINTER_AXIS_IGNORED`                         | `pointerMove` `params.axis` set on a `namedEffect`/`customEffect` (axis only applies to `keyframeEffect`).                                                                                                                                                | `POINTER_AXIS`           |
| `INVALID_CSS_PROPERTY_NAME`                    | A keyframe or state-effect property name is neither camelCase nor kebab-case (both casings are accepted; this one cannot be normalized).                                                                                                                  | `CSS_PROPERTY_NAME`      |
| `INVALID_INSET`                                | `viewEnter` `params.inset` is not 1–4 whitespace-separated CSS lengths/percentages.                                                                                                                                                                       | `VIEW_INSET`             |
| `FUNCTION_OFFSET_EASING`                       | A sequence's `offsetEasing` is a function, so `generate()` omits that sequence from the generated CSS.                                                                                                                                                    | `OFFSET_EASING`          |
| `NAMED_EFFECT_INVALID_PARAM` (error)           | A `namedEffect` param does not match its effect's registered `schema` (type, enum values, min/max, length/angle format).                                                                                                                                  | `NAMED_EFFECT_PARAMS`    |
| `NAMED_EFFECT_UNKNOWN_PARAM`                   | A `namedEffect` param is not declared in its effect's registered `schema` (e.g. a renamed param).                                                                                                                                                         | `NAMED_EFFECT_PARAMS`    |
| `REDUCED_MOTION_SELF_REFERENCE`                | An effect's `reducedMotionPolicy` names the effect itself, which is the same as `'ignore'`.                                                                                                                                                               | `REDUCED_MOTION`         |
| `REDUCED_MOTION_SHADOWED_EFFECT_ID`            | A `config.effects` key is `ignore` / `cancel` / `collapse`, so `reducedMotionPolicy` can't name it.                                                                                                                                                       | `REDUCED_MOTION`         |
| `REDUCED_MOTION_ANIMATION_END_SOURCE_MISMATCH` | An `animationEnd` source effect gets a different `reducedMotionPolicy` where it plays than from its registry entry, which is all the `animationEnd` trigger sees.                                                                                         | `REDUCED_MOTION`         |
| `REDUCED_MOTION_COLLAPSE_CANCELS` (info)       | A collapsed effect has no end state (infinite iterations, or `viewProgress` / `pointerMove`), so reduced motion cancels it. Not reported when no `reducedMotionPolicy` is set.                                                                            | `REDUCED_MOTION`         |
| `SCROLL_STATE_NAME_ONLY_OFFSET` (info)         | A toggled `scrollState` state effect on a scroller given only by `containerName`, with a nonzero `offset`. `generate()` can't render it, so the state applies only once `Interact.create()` runs. Add the scroller's `scrollerSelector` to pre-render it. | `SCROLL_STATE`           |

The instance's `reducedMotionPolicy` (an `Interact.setup()` / `Interact.create()` option) isn't part of the config, so the `REDUCED_MOTION_*` checks take it to be the default `'collapse'`.

---

## Zod schema exports

The package re-exports its zod schemas so host projects can compose their own schemas:

```ts
import {
  InteractConfigSchema,
  Interaction,
  TriggerType,
  ViewEnterParams,
  PointerMoveParams,
  AnimationEndParams,
  ScrollStateParams,
  ScrollStateScroller,
  ScrollDirection,
  TriggerParams,
  Effect,
  EffectRef,
  EffectSource,
  TimeEffect,
  NamedEffect,
  SequenceConfig,
  SequenceConfigRef,
  Keyframe,
  LengthPercentage,
  RangeOffset,
  Condition,
} from '@wix/interact-validate';
import { z } from 'zod';

const ExperienceSchema = z.object({
  version: z.string(),
  interact: InteractConfigSchema,
});
```

**Rules:**

- `InteractConfigSchema` is `.strict()` — unrecognized top-level keys produce `SCHEMA_UNRECOGNIZED_KEYS`.
- `InteractConfigSchema` carries a `.transform()`, so a successful `.parse()` returns the config augmented with an internal `warnings` array; `validateInteractConfig` consumes that for you.
- `customEffect` and function-valued `offsetEasing` are accepted as opaque functions (`z.custom<Function>`) — they are not deep-validated, so JS-authored configs with function fields validate correctly. A function `offsetEasing` is still structurally valid, but raises the `FUNCTION_OFFSET_EASING` warning because `generate()` cannot compile it to CSS.
- Interactions and effects accept `$`-prefixed plugin fields (e.g. `$splitText`) — config routed to plugins registered via `Interact.use()`. Interaction/effect schemas use `.catchall(z.unknown())` + a key check instead of `.strict()`: `$`-prefixed fields are accepted with opaque values (validate has no knowledge of any plugin's shape), while any non-prefixed unknown key is still reported as `SCHEMA_UNRECOGNIZED_KEYS` (typo detection preserved). The top-level `InteractConfigSchema` stays `.strict()`.

---

## Generation guidance for agents

- After generating a config, run `validateInteractConfig(config)` and **fix every `error`** before emitting. Prefer to fix `warning`s too.
- For a hard gate, use `assertValidInteractConfig(config)` or `validateInteractConfig(config, { strict: true })`.
- For static/pre-rendered site output, prefer: validate → `registerEffects()` →
  `generate(config, { useFirstChild })` at build/generation time → embed CSS in
  `<head>` (`<style>` or linked `.css`) or at the start of `<body>` with
  `blocking="render"`. If only part of the config is available then, validate and
  generate the static and runtime-dependent configs separately. If splitting is
  impractical, validate and generate the complete config at runtime before
  `Interact.create()`.
- Mirror the core generation rules: do not invent `namedEffect` types, do not attach DOM listeners manually, use `overflow: clip` (not `hidden`) on scroll-tracked ancestors. See [full-lean.md](https://wix.github.io/interact/rules/full-lean.md).

---

## Limitations — what is NOT checked

The validator is **static**. It cannot see the DOM or the browser, so the following are out of scope — keep applying the trigger rule files for these:

- **DOM-dependent issues** — element existence for a `key`/`selector`, `overflow: hidden` ancestors breaking `viewProgress`, `pointer-events: none` on a source, `:first-child` presence.
- **Unregistered presets** — `namedEffect` params are checked (`NAMED_EFFECT_INVALID_PARAM` / `NAMED_EFFECT_UNKNOWN_PARAM`) only against presets registered on `Interact` in the same process. A `namedEffect.type` that isn't registered is not reported, and its params are not checked. **Register presets before validating** (`Interact.registerEffects(presets)`) to check their options — e.g. in the build or CI step, not in shipped browser code. See the [preset rules](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/presets-main.md).
- **Documented authoring pitfalls with no static signal**, which the trigger rule files cover instead:
  - `overflow: hidden` ancestors breaking `viewProgress` → [viewprogress.md](https://wix.github.io/interact/rules/viewprogress.md).
  - Whether a `keyframeEffect`/`namedEffect` actually changes size/position when it cannot be introspected (e.g. `namedEffect` options) — only inline `keyframeEffect` transforms are scanned for `HIT_AREA_SHIFT`.
  - Reduced-motion alternatives, perspective usage, and other authoring guidance with no static signal.

> **Note:** Several pitfalls that previously had "no static signal" are now flagged as **warnings** (see the rule-derived semantic warnings above): same source+target on `viewEnter` with a non-`once` `triggerType` (`SAME_ELEMENT_RETRIGGER`), hit-area shift from inline `keyframeEffect` transforms on `hover`/`click`/`interest`/`activate`, or `pointerMove` with `hitArea: 'self'` (`HIT_AREA_SHIFT`), and missing `fill: 'both'` (`RECOMMENDED_FILL_BOTH`, an `info` hint). These are heuristic and conservative (they skip ambiguous cases to avoid false positives), so the trigger rule files remain the authoritative guidance.

For the full API, usage recipes, and the same catalogue in package form, see the [`@wix/interact-validate` README](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md).
