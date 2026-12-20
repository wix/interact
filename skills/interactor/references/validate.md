# Config validation (@wix/interact-validate)

Static schema + referential validation for `InteractConfig`. Runs with no DOM — safe in Node, CI, and agent scratch scripts. Full error catalogue: [rules/validate.md](https://wix.github.io/interact/rules/validate.md).

## When to validate

- **Always (agent):** before `generate()` / `Interact.create()` and before declaring done.
- **Order matters — validate the config you authored, before any runtime call touches
  it.** Both `generate()` and `create()` inject generated ids into the config in place,
  so validating (or serializing) it afterwards reports spurious errors and ships an
  invalid config. Snapshot or emit it first. See "`generate()` and `create()` both
  mutate…" in `config-schema.md`.
- **After validation, for static site output:** follow the canonical CSS
  generation policy in `references/integration-recipes.md`.
- **Never ship:** no `@wix/interact-validate` import or call in the code you deliver — unless the user explicitly asked for a permanent dev/CI guard.
- **Optional permanent guard:** keep `assertValidInteractConfig` in bundled user code as a devDependency — only when scaffolding or the user asks for CI. Distinct from the temporary injection loop below.

## Quick API

```ts
import { validateInteractConfig, assertValidInteractConfig } from '@wix/interact-validate';

const { valid, errors } = validateInteractConfig(config);
// valid: true when no severity:'error' issues remain (warnings alone keep valid:true)

assertValidInteractConfig(config); // throws InteractValidationError on failure
```

```ts
type ValidationError = {
  code: string;
  message: string;
  path: (string | number)[];
  severity: 'error' | 'warning' | 'info'; // only 'error' makes valid: false; 'info' is a hint
};
```

**Options:** `strict` (promote warnings and infos to errors), `max` (truncate issue list), `severityOverrides` (per rule category — see full docs).

**Register presets first.** `namedEffect` params are validated against the `schema`
of the presets registered on `Interact` **in the same process**. In the scratch/dev
script, call `Interact.registerEffects(...)` with the presets the config uses before
validating (see the example below). Unregistered `type` names are not reported and
their params go unchecked.

### Codes to know

Full catalogue in [rules/validate.md](https://wix.github.io/interact/rules/validate.md). The ones agents hit most since 2.8:

| Code                                           | Severity                                 | Means                                                                                                   |
| :--------------------------------------------- | :--------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| `NAMED_EFFECT_INVALID_PARAM`                   | error                                    | A preset param doesn't match the registered preset's schema (type, enum, min/max, length/angle format). |
| `NAMED_EFFECT_UNKNOWN_PARAM`                   | warning                                  | A param the registered preset doesn't declare (often a renamed one) — remove or rename it.              |
| `REDUCED_MOTION_EFFECT_NOT_FOUND`              | error on an effect; warning if inherited | A `reducedMotionPolicy` names an effectId missing from `config.effects` — the effect collapses.         |
| `REDUCED_MOTION_INCOMPATIBLE_EFFECT`           | error on an effect; warning if inherited | The named effect is another kind (time / scroll-or-pointer-driven / state) — the effect collapses.      |
| `REDUCED_MOTION_SELF_REFERENCE`                | warning                                  | The policy names the effect itself — same as `'ignore'`.                                                |
| `REDUCED_MOTION_SHADOWED_EFFECT_ID`            | warning                                  | A `config.effects` key is `ignore` / `cancel` / `collapse`, so no policy can name it.                   |
| `REDUCED_MOTION_ANIMATION_END_SOURCE_MISMATCH` | warning                                  | An `animationEnd` source effect's policy differs from its registry entry's — set it on the entry.       |
| `REDUCED_MOTION_COLLAPSE_CANCELS`              | info                                     | A collapsed effect has no end state (looping, `viewProgress`, `pointerMove`), so it's dropped.          |

The `REDUCED_MOTION_*` checks assume the instance default `'collapse'` (the
instance's `reducedMotionPolicy` isn't part of the config). The former
`SCROLL_RANGE` codes were removed — the validator no longer checks a scroll preset's
`range`; `NAMED_EFFECT_*` covers preset params once presets are registered.
`SCHEMA_UNRECOGNIZED_KEYS` at the root often means a `reducedMotionPolicy` was put on
the config root — move it to an interaction, sequence or effect.

---

## How to RUN the validator (by environment)

| Environment                                             | Config is…     | How the agent runs validation                                                                                                               |
| ------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| This monorepo                                           | any            | `@wix/interact-validate` is built + symlinked; run a scratch `node` script that imports it and calls `validateInteractConfig(config)`.      |
| User project, package already installed                 | any            | Scratch script or dev test importing the installed package.                                                                                 |
| User project, package NOT installed, **static** config  | static literal | `npm i -D @wix/interact-validate` → validate in scratch script → **`npm uninstall`** it. Nothing touches shipped files.                     |
| User project, package NOT installed, **dynamic** config | runtime-built  | If builder module is importable in isolation → dev-only validation script (never ships). Else → temporary in-page injection (next section). |

### Static config — scratch script example

```js
// validate-scratch.mjs — delete after use; never commit to user project
import { Interact } from '@wix/interact';
import { FadeIn } from '@wix/motion-presets'; // the presets the config uses
import { validateInteractConfig } from '@wix/interact-validate';

Interact.registerEffects({ FadeIn }); // so namedEffect params get checked

const config = {
  /* paste the literal you authored */
};
const { valid, errors } = validateInteractConfig(config);
for (const e of errors)
  console.error(`[${e.severity}] ${e.code} at ${e.path.join('.')}: ${e.message}`);
if (!valid) process.exit(1);
```

---

## Temporary injection loop (dynamic configs)

Use when the config is assembled at runtime (from data/props/fetch/loops) and cannot be read as a literal.

1. **Inject** `assertValidInteractConfig(config)` (or `validateInteractConfig(config)` + `console.error(errors)`) on the line immediately before `generate()` / `create()`.
2. **Add the import for the run only:**
   - Bundled → temp `-D` devDep + `import { assertValidInteractConfig } from '@wix/interact-validate'`
   - CDN → temp `import { assertValidInteractConfig } from 'https://esm.sh/@wix/interact-validate'`
3. **Run and reach the code path** — dev server / build / test. Validation only happens if that path executes.
4. **Runtime-reachability caveat:** configs built lazily, conditionally, or inside event handlers must be **triggered** during the test run. A plain page load that never hits the builder silently passes without validating anything.
5. Fix every `severity: 'error'`; re-run until valid.
6. **Removal is the loop-terminal step.** Remove the call, import, any `esm.sh` import, and any temporary `package.json` devDep. Verify:

```bash
grep -REn 'interact-validate|validateInteractConfig|assertValidInteractConfig|InteractValidationError' <shipped files>
# expect: no matches
```

**Middle case (preferred):** if the dynamic config's builder is importable in isolation, write a dev-only validation script that imports the builder, constructs the config, and validates it — never ships, no removal step, no reachability risk.

---

## Optional permanent in-code guard (bundled, opt-in)

Only when scaffolding a new project or the user asks for CI — **not** the temporary injection above:

```ts
import { assertValidInteractConfig } from '@wix/interact-validate';

Interact.registerEffects({ FadeIn }); // first, so namedEffect params get checked
assertValidInteractConfig(config); // throws InteractValidationError
const css = generate(config, { useFirstChild: false });
Interact.create(config);
```

Install as devDependency: `npm install -D @wix/interact-validate`.

**Plugin fields:** only `$`-prefixed keys on an interaction/effect pass through as
opaque plugin config. A non-prefixed unknown key is rejected as an unrecognized
field — so a mistyped plugin field name (e.g. `splitText` instead of `$splitText`)
surfaces as a validation error.

---

## What validate does NOT check

Keep applying the semantic checklist in SKILL.md and trigger/preset references for:

- **Unregistered presets** — a `namedEffect.type` that isn't registered in the validation process is not reported, and its params are not checked (registered presets' params **are** checked — register before validating)
- **DOM / markup** — element existence for keys/selectors, matching `data-interact-key` / `interactKey`
- **`registerEffects()` order** — unregistered presets log a warning, not a validation error
- **FOUC / `generate()`** — CSS injection, `useFirstChild` parity (validator also emits `RECOMMENDED_FILL_BACKWARDS` when a `viewEnter` + `once` named/keyframe effect targeting another element or using a same-element delay omits `backwards`/`both`, and `FUNCTION_OFFSET_EASING` when a sequence's function easing keeps it out of the generated CSS)
- **Plugin registration / value shape** — whether the plugin is registered via `Interact.use()`, whether the `$<name>` value is valid for the plugin, or whether a `container` selector matches anything in the DOM
- **`overflow: clip`** — ancestors with `overflow: hidden` break `viewProgress`
- **Instance options** — whether `generate()` got the same `reducedMotionPolicy` / `forceReducedMotion` / `configIndex` as `Interact.setup()` / `Interact.create()`

---

## Full documentation

- [rules/validate.md](https://wix.github.io/interact/rules/validate.md) — complete API, error-code catalogue, severity model
- [@wix/interact-validate README](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md)
