---
name: Docs refresh PRs
overview: 'Refresh documentation against master at a88dee18 (Interact 2.8.8, Motion 2.2.4, motion-presets 1.1.0, interact-validate 0.3.0, SplitText 0.2.1). Six PRs: READMEs, agent instructions, package Markdown, the static docs site, rules and generated indexes, then the interactor skill.'
todos:
  - id: pr-readmes
    content: 'PR 1: update the root and package READMEs, CONTRIBUTING.md and CHANGELOG.md gaps (reduced motion, generate/setup options, presets inventory and parameter fixes, validator catalogue)'
    status: pending
  - id: pr-agents
    content: 'PR 2: refresh both AGENTS.md files, preserve and verify both CLAUDE.md symlinks'
    status: completed
  - id: pr-docs
    content: 'PR 3: reconcile Interact and Motion Markdown indexes, signatures, examples, links and design notes with source'
    status: completed
  - id: pr-site
    content: 'PR 4: reconcile static chapters with package docs, check sidebar, fragments, deployed paths, demo pins and controls'
    status: pending
  - id: pr-rules
    content: 'PR 5: update Interact, Motion and preset rules, generate-llms.mjs and its spec; verify both ignored outputs'
    status: completed
  - id: pr-skill
    content: 'PR 6: align the repository interactor skill, references, examples, fixtures and evals with the reviewed rules; verify the archive'
    status: pending
isProject: false
---

# Documentation refresh: six PRs

## Shared source of truth

Paths below are repo-root relative. Check public exports, types, implementations and tests before copying prose. Package manifests set the version baseline; the single root `CHANGELOG.md` has sections per package, not entries for every version bump. `docs/reduced-motion-design.md` is historical rationale, not the API contract.

- **Two documentation surfaces:** `packages/interact/docs/` and `packages/motion/docs/` are repository Markdown, including API references. `apps/docs/chapters-v2/` is separately authored, deployed HTML. Neither generates the other. Link readers to the corresponding surface, not a Markdown path under `/docs/`.
- **Triggers:** distinguish the six commonly taught triggers (including `animationEnd`) from the additional implemented `activate` and `interest` presets. `Interact.allowA11yTriggers` defaults to `true` (`src/core/Interact.ts`), so `click` already behaves like `activate` (click + keydown) and `hover` like `interest` (adds focus) unless `Interact.setup({ allowA11yTriggers: false })` turns that off; see `src/handlers/{index,constants}.ts`. Never present accessible triggers as opt-in. Avoid claiming six is the complete union; eight triggers are implemented. `scrollState` is typed (and its types are exported since 2.8.8) but its handler is a no-op and the validator does not accept it. Defer usage docs, examples and skill recommendations until runtime and validation ship; recheck before merging.
- **Reduced motion (interact 2.8.0, breaking):**
  - `reducedMotionPolicy` takes `'collapse'` (the default), `'ignore'`, `'cancel'`, or an effectId. It can be set on interactions, sequences, and effects, and the most specific level wins.
  - `reducedMotionPolicy` and `forceReducedMotion` are also options on `Interact.setup()`, `Interact.create()`, and `generate()`. `generate()` must receive the same values as the instance.
  - Under collapse, effects get duration 0 but keep their delay and iterations, so finite multi-iteration animations jump to their end state. Looping, `viewProgress`, and `pointerMove` effects are dropped, and sequence staggers collapse.
  - The policy is never set at the config root: top-level `InteractConfig` has no `reducedMotionPolicy`.
  - Opt out with `Interact.setup({ reducedMotionPolicy: 'ignore' })`.
  - `reducedMotion` was removed from `InteractOptions`, and the `context` argument was removed from `getSequence`/`addToSequence`.
- **Plugins:** `Interact.use(name, plugin, { defer })`, `Interact.ready(name, key?)`, `@wix/splittext/plugin`, and `generate()` style generators. `$` fields go on interactions and effects (including sequence steps), not the config or sequence itself. The existing `guides/plugins.md`, `rules/plugins.md` and site chapter already cover promises and deferral. Reuse them for object-identity deduplication, cleanup/rejection, siblings waiting together, late targets, and which `viewEnter`/`animationEnd` events replay (not clicks or hovers).
- **Other interact changes:**
  - `configIndex` for multiple configs on one page.
  - `Interact.getRegisteredEffect()`.
  - `generate()` merges interaction **media and container** conditions onto effects and sequences; `selector` conditions are not merged (`packages/interact/src/core/resolvers.ts`, container added in #437). At runtime, interaction media conditions gate the whole interaction (`getMediaQuery` in `src/core/add.ts`). Verify runtime container behavior in `src/utils.ts` before documenting it.
  - Interact 2.8.4–2.8.7: missing instance/controller lookups no longer warn; an explicit `selector`/`listContainer` matching nothing does not fall back to the root. Show an outside source targeting every `item[]` after source plugins are ready; distinguish that from per-item sources. Cancelled steps must not block siblings.
  - `pointerMove` tracks the viewport by default; only explicit `hitArea: 'self'` tracks the source. Keep validator advice consistent.
  - `generate()` writes part animations onto `[data-motion-part~=...]` elements.
  - Event-trigger animations are cancelled on cleanup.
- **Motion:**
  - Named effects can declare `parts`.
  - `getCSSAnimation()` returns `part` instead of `target`.
  - `getRegisteredEffect(name, warn?)` is exported.
  - `suffix` belongs to Motion options and Interact's resolved data, not the public Interact `EffectBase` schema. Do not teach authors to add it to Interact configs.
  - `transitionDelay` was removed.
- **Presets:**
  - #330 schema conventions and parameter renames.
  - Background-scroll part renames: `BG_LAYER` becomes `MEDIA_CLIP`, `BG_MEDIA` becomes `MEDIA_WRAPPER`, and `BG_IMG` becomes `MEDIA`.
  - Every preset honors `suffix`.
  - New `@wix/motion-presets/browser` entry point.
  - Entrance presets default to `fill: 'backwards'`.
- **Validate:**
  - The `REDUCED_MOTION_*` codes and the `NAMED_EFFECT_INVALID_PARAM`/`NAMED_EFFECT_UNKNOWN_PARAM` checks were added.
  - The `SCROLL_RANGE` codes were removed.
  - `info` severity exists.
  - `HIT_AREA_SHIFT` covers the discrete triggers (`hover`, `click`, `interest`, `activate`) and `pointerMove` only with explicit `hitArea: 'self'`.

**Delivery:** PRs 1–5 can start in parallel from `master`. Agree on examples and anchors between PRs 3 and 4 before adding cross-links. Finalize PR 6 against reviewed PR 5. Keep runtime changes, feature implementation and new demo design out of this refresh.

**Progress (integration branch `docs/readmes-refresh`):** PR 2 ([#448](https://github.com/wix/interact/pull/448)), PR 3 ([#451](https://github.com/wix/interact/pull/451)), and PR 5 ([#450](https://github.com/wix/interact/pull/450)) are merged. PR 1 is open ([#447](https://github.com/wix/interact/pull/447) → `master`). PRs 4 and 6 are not started.

**Every PR:** run `nvm use` before CLI commands, `git diff --check` and `yarn format:check` (which excludes `apps/docs/`). Check changed links and fragments from their actual publishing context. For runnable configs register relevant presets before parameter validation, check with `@wix/interact-validate`, and exercise the documented integration. Keep validation out of shipped browser code. Recheck the baseline if releases land during the refresh.

---

## PR 1: README.md files (branch `docs/readmes-refresh`) — open #447

- [README.md](README.md):
  - Add a short "Reduced motion" section: the default collapse, the policy levels, the setup/create/generate options, and the opt-out.
  - Add `reducedMotionPolicy` to the configuration-schema snippet (about lines 349-367).
  - Mention async/deferred plugins (`use`, `defer`, `ready`), `configIndex`, media and container condition inheritance, and accessible trigger behavior (on by default).
  - Fix the table row at line 31, which joins two links without a separator.
  - Line 422: Node ≥ 18 should be ≥ 20 (same drift as `CONTRIBUTING.md`).
- [packages/interact/README.md](packages/interact/README.md):
  - Line 433: list the full `generate()` options (`useFirstChild`, `plugins`, `configIndex`, `reducedMotionPolicy`, `forceReducedMotion`).
  - Add a reduced-motion section that includes the breaking-change note.
  - Document the `Interact.setup()` and `create()` options, plugin `defer`/`ready`, `getRegisteredEffect()`, and instance `destroy({ clearCache })` vs static `Interact.destroy()`.
  - Keep the existing `chapters-v2` links (lines 481-486) and the GitHub API reference link (line 487); check destinations and add direct plugin and policy links where useful. Clarify the trigger table's scope and state that `click`/`hover` get accessible behavior by default.
  - The type block at lines 203-209 is the top-level `InteractConfig`, which correctly has no policy. Show `reducedMotionPolicy` on interactions, sequences and effects instead, and say it is never set at the root. Cross-link the splittext plugin.
  - Line 19 says "75+" presets; make it exactly 75, matching the presets README.
- [packages/motion/README.md](packages/motion/README.md): add `getRegisteredEffect`, `getElementAnimation`/`getElementCSSAnimation`, `parts`/`data-motion-part`, `suffix`, and the `part` field returned by `getCSSAnimation()` to the API table (lines 103-111).
- [packages/motion-presets/README.md](packages/motion-presets/README.md):
  - Fix the preset count at line 13: there are 75 exported presets across 5 categories, while the README says 62 across 4.
  - Add `CustomMouse` to the mouse list (line 160).
  - Line 186: `MoveScroll` takes `direction`, not `from`.
  - Rewrite the Accessibility section (lines 216-239) around `reducedMotionPolicy`.
  - Add the `/browser` entry point, `suffix`, and the entrance default `fill: 'backwards'`.
  - Mark background-scroll as experimental, with the `MEDIA_*` part names.
- [packages/interact-validate/README.md](packages/interact-validate/README.md):
  - Add the `REDUCED_MOTION` and `NAMED_EFFECT_PARAMS` categories and codes to the severity table (lines 148-162) and the rule catalogue (lines 178-226).
  - Add `reducedMotionPolicy` to the schema list.
  - Line 85: add `'info'` to `severity`.
  - Line 183: the "every object is strict" claim is wrong because `$`-prefixed keys are allowed.
  - Line 202: `ANIMATION_END_CYCLE` is a warning, not an error.
  - Line 215: `HIT_AREA_SHIFT` lists only `hover`/`pointerMove`. It applies to `hover`, `click`, `interest`, `activate`, and to `pointerMove` only with explicit `hitArea: 'self'` (`src/semantic/fouc.ts`).
  - Line 278: the peer range is still `^2.4.0`. Match the manifest peers (`@wix/interact` `^2.8.8`, optional `@wix/splittext` `^0.2.1`). Explain runtime registry access for named parameter checks; distinguish unregistered names (not reported) from invalid registered options.
  - `REDUCED_MOTION_EFFECT_NOT_FOUND` and `REDUCED_MOTION_INCOMPATIBLE_EFFECT` are not in `RULE_CODE_MAP` (`src/errors.ts`), so `severityOverrides` probably cannot reach them, and their severity depends on the level (error on effects, warning on interactions/sequences). Confirm, then document it; fixing the map is a runtime change and out of scope.
  - Add `validateSplitTextOptions` to the splittext example.
  - Note that an effect referenced only by a `reducedMotionPolicy` is not reported as unused.
- [packages/splittext/README.md](packages/splittext/README.md): add `validateSplitTextOptions` alongside plugin validation, verify plugin guide anchors and count/index CSS variables. Check hydration guidance against the async plugin guide.
- [CONTRIBUTING.md](CONTRIBUTING.md): the human-facing contributor guide.
  - Node version: line 39 says `>=18`; the repo uses `>=20` and `.nvmrc` 22.14.0.
  - Project structure (lines 94-104): add the missing apps and packages, `skills/`, and `docs/`.
  - Keep existing `dev:demo`/`dev:docs` (it already describes the docs as static); add `dev:website`, `serve`, `serve:public`, `generate:llms` and the playground app. Link `apps/docs/README.md` for static site authoring and separate that from package Markdown.
  - Accessibility (lines 234-240): point to `reducedMotionPolicy`.
- [CHANGELOG.md](CHANGELOG.md): fix the truncated Interact 2.8.5 bullet at line 133 ("While a `viewEnter` or `animationEnd` unit is held back…" has no predicate; it should say the event is replayed once the unit attaches). Add the missing entries: Interact 2.8.8 (exported `scrollState` types, no runtime support yet) and the `@wix/motion-presets/browser` entry point (#316). Do not invent entries for plain version bumps.

## PR 2: AGENTS.md files (branch `docs/agents-md-refresh`) — merged #448

- [AGENTS.md](AGENTS.md) and `apps/website/AGENTS.md` each have a sibling `CLAUDE.md` symlink. Edit only the two targets; verify both links still resolve to their local `AGENTS.md` and retain Git mode `120000`. Root guidance:
  - Fix the dependency graph. Distinguish standalone SplitText from its Interact plugin. Replace the validator's “only for config types” claim: check the registry lookup in `packages/interact-validate/src/semantic/namedEffectParams.ts` as well as type parity, optional SplitText peer and `/splittext` export.
  - Fix the entry-point counts. Add `@wix/splittext/plugin`, `@wix/interact-validate/splittext`, and `@wix/motion-presets/browser`.
  - Add one-line concept notes on the interact package: `reducedMotionPolicy`, plugins and defer, `configIndex`, and the `generate()` options bag.
  - Map `apps/` (demo, static docs, playground, website), `skills/interactor/`, package docs, design notes and the root changelog. Route site tasks to `apps/docs/README.md` and its local visual-example guidance; do not treat the docs folder as a buildable workspace.
  - Add an index of the rules folders under `packages/*/rules/`. Only the interact rules are deployed to `/rules/`.
  - Expand the CLI block with `test`, `lint`, `format`, `format:check`, `dev:*`, `serve`, and `generate:llms`.
  - Link to `CONTRIBUTING.md`.
- [apps/website/AGENTS.md](apps/website/AGENTS.md):
  - Line 17: `yarn http-server` doesn't exist; use `yarn serve` or `yarn dev:website`.
  - Add `theme.css`, the generated `critical-interact-*.css`, `assets/critical-css-configs.mjs`, and the `scripts/generate-critical-css.mjs` step called from `build-landing.sh`.
  - Lines 85-86 say the docs are "copied as-is from `apps/docs`". Mirror `.github/workflows/interactdocs.yml`: only `index.html`, `chapters-v2/`, `visual-examples/` and `design-system/docs/` are copied, plus the playground, `/rules/` and both LLM indexes. Contrast website `assets/lib/` builds with published CDN imports in docs examples.

## PR 3: package Markdown (branch `docs/package-docs-refresh`) — merged #451

**Indexes:** add `guides/plugins.md` and `guides/sequences.md` to `packages/interact/docs/README.md`; `guides/README.md` already links both. Update the v2.0.0 version note at `docs/README.md:189`. Link to live chapters for demos. Keep the existing policy sections in `api/types.md` and `guides/conditions-and-media-queries.md` as reference and guide respectively.

**Broken links (151, all in the interact tree; Motion has none):** most come from index pages listing pages that were never written. Trim these indexes to existing pages instead of repairing link by link, and point any still-useful topic at a real guide or live chapter:

- `advanced/README.md` (7 missing pages), `examples/README.md` (7 missing pages, including `scroll-animations.md` and `responsive-interactions.md`), `integration/README.md` (12 missing pages, including `performance.md`, `ssr.md` and `vanilla-js.md`).
- Single links: `performance.md` from `lists-and-dynamic-content.md`, `list-patterns.md` and `hover-effects.md`; `scroll-animations.md` from `entrance-animations.md`; `../guides/effects.md` from `api/README.md:175`.

**Trigger counts:** `guides/understanding-triggers.md:3` says "all 9 trigger types" but its table lists 8, and `guides/README.md:13` says 6. Use eight implemented triggers consistently. `api/types.md`'s `TriggerType` can keep omitting `scrollState` while usage docs are deferred, but add a note that the type exists.

**Reduced motion in the interact docs:**

- [packages/interact/docs/api/functions.md](packages/interact/docs/api/functions.md): add `reducedMotionPolicy` and `forceReducedMotion` to `GenerateOptions` (lines 208-212), with a note that they must match the instance, and update the `generate()` row of the overview table (line 19). Document the part-animation CSS output.
- [packages/interact/docs/api/interact-class.md](packages/interact/docs/api/interact-class.md): reconcile the short `create()` signature with the options already documented below it. Cover `getSequence`/`addToSequence`/`removeFromSequences` without the `context` argument, and `getRegisteredEffect`; `guides/sequences.md:452` already sends readers here for them. Check plugin callback returns and teardown; `allowA11yTriggers` (lines 155-185) is already accurate. Fix `namedEffect: 'bounce'` (line 380).
- [packages/interact/docs/api/types.md](packages/interact/docs/api/types.md): delete the stale `Interaction` block at lines 112-120 (required `effects`, no `sequences`/`listItemSelector`); the block at lines 851-859 is already current. Align `Effect`/`EffectRef`, sequence definitions and references with `src/types/{config,effects}.ts`. Link the existing `ReducedMotionPolicy` (lines 864-883, accurate) where accepted. Fix `slideInLeft` (line 521).
- `api/element-selection.md`, `guides/lists-and-dynamic-content.md` and `examples/list-patterns.md`: illustrate omitted vs unmatched selectors, single-source fan-out, late list items and plugin readiness. Link to the existing async/replay sections in `guides/plugins.md`; check `guides/understanding-triggers.md` and `api/interaction-controller.md` against actual handlers and lookup behavior.
- [packages/interact/docs/guides/conditions-and-media-queries.md](packages/interact/docs/guides/conditions-and-media-queries.md):
  - Line 63 says cascading only works with effect-level conditions. Correct it: interaction media and container conditions are merged onto effects and sequences in generated CSS; selector conditions are not.
  - Point the dual-interaction pattern (lines 208-269 and 1065-1083) to the Reduced Motion Policy section.
- Prefer `reducedMotionPolicy` for ordinary fallbacks in the following pages. Preserve intentional media-query lessons and explain when a manually gated fallback itself needs `'ignore'`:
  - [effects-and-animations.md](packages/interact/docs/guides/effects-and-animations.md) lines 587-625; also add pointerMove `transitionDuration`/`transitionEasing` for keyframe and custom effects.
  - [sequences.md](packages/interact/docs/guides/sequences.md) lines 407-444; also add a note that staggers collapse.
  - [understanding-triggers.md](packages/interact/docs/guides/understanding-triggers.md) line 687; also add a troubleshooting note on cleanup cancelling animations.
  - [configuration-structure.md](packages/interact/docs/guides/configuration-structure.md) lines 243-258.
  - [examples/hover-effects.md](packages/interact/docs/examples/hover-effects.md) lines 895-924.
- [packages/interact/docs/integration/react.md](packages/interact/docs/integration/react.md): add `defer: 'hydrated'` plus `Interact.ready`, and SSR `generate()` with `configIndex` and the reduced-motion options.

**Pre-existing errors:**

- Fix `namedEffect` values, checking each against `packages/motion-presets/src/library/**`. Two separate problems:
  - Presets that don't exist: `Scale` (`configuration-structure.md:127,263`, `effects-and-animations.md:314,360`, `conditions-and-media-queries.md:356`, `api/element-selection.md:401`), `SlideUp` (`configuration-structure.md:311`, `effects-and-animations.md:540`), `slideInLeft` (`api/types.md:521`), and `FlyIn` (`docs/reduced-motion-design.md:71`). Replace with a real preset and valid params.
  - Real presets written as strings instead of `{ type }` objects: `'FadeIn'` (`configuration-structure.md:37,75`, `conditions-and-media-queries.md:422`, `understanding-triggers.md:261`), `'Pulse'` (`configuration-structure.md:279,1036`) and `'bounce'` (`api/interact-class.md:380`, use `Bounce` or `BounceIn`).

**Motion docs:**

- [api/core-functions.md](packages/motion/docs/api/core-functions.md) (lines 84-112), [guides/ssr-css.md](packages/motion/docs/guides/ssr-css.md) (lines 20-39), `getting-started.md` (lines 63-74, destructures `target`) and `api/README.md` (line 10); `api/types.md` already documents `part` correctly. `getCSSAnimation()` returns a part name or `undefined`, not a selector. The first argument is retained but unused. Show caller-built selectors for base and part layers; fix destructuring and output examples, not legitimate DOM `target` parameters. Add `getRegisteredEffect(name, warn?)`, element helpers and `suffix`.
- [guides/custom-effects.md](packages/motion/docs/guides/custom-effects.md) lines 301 and 311: replace `BG_LAYER` with the `MEDIA_*` part names.
- [core-concepts.md](packages/motion/docs/core-concepts.md) and [api/get-sequence.md](packages/motion/docs/api/get-sequence.md): note that motion's own `reducedMotion` option still exists but interact no longer passes it.
- Delete [packages/motion/docs/DOCS_AUDIT.md](packages/motion/docs/DOCS_AUDIT.md). Only this plan links to it, most findings are resolved, and the remaining ones (`part` vs `target`, `BG_LAYER`, Motion's `reducedMotion`) are covered by the items above.

**Design doc:** add an "Implemented in @wix/interact 2.8.0" status header to [docs/reduced-motion-design.md](docs/reduced-motion-design.md), fix its `FlyIn` example, and link to it from the conditions guide and the `ReducedMotionPolicy` section of `types.md`.

**Check:** crawl relative Markdown file and heading links across both trees, including index pages; spot-check GitHub-rendered anchors. Verify representative generated CSS with and without a part, and with matching multi-config/reduced-motion options. The site server does not render these Markdown files.

## PR 4: static docs site (branch `docs/static-site-refresh`)

The replacement site has 28 chapters, no build step and no `src/config/navigation.ts`. Plugins and both sequence chapters already appear in `design-system/docs/docs-nav-v2.js` and the `MIGRATED` list in `docs-v2-canonical.js`. Do not add duplicate pages or revive `chapters/`.

- Sidebar: `docs-nav-v2.js` lines 83-87 still list `advanced-topics.html` and `common-patterns.html`, which don't exist; `docs-v2-canonical.js` filters them out. Remove both entries (or comment them as intentionally hidden), and do not write those pages in this refresh.
- In `apps/docs/chapters-v2/source-target.html` line 242, correct the claim that `hitArea: 'self'` is the default. Match `pointermove.html`, `packages/interact/src/handlers/pointerMove.ts` and the validator. Check `what-is-a-trigger.html`, `click-hover.html` and config tables for consistent accessible trigger guidance.
- `reducedMotionPolicy` is already introduced in `what-is-an-interaction.html`, `effects-array.html`, `what-is-a-sequence.html` and `named-effects.html`, and explained in `understanding-conditions.html` (`#reduced`). Add it to `config-object.html` and `using-sequences.html`, linking to `#reduced`. Check that every chapter describes media and container inheritance, stagger collapse and valid fallback kinds consistently. Keep `html-integration.html` as the home for SSR, `configIndex` and option parity.
- Cross-check `plugins.html`, `source-target.html` and `using-lists.html` against the Markdown guide and list tests. Check preset registration, parameters and defaults in `named-effects.html` and copied snippets, including `final-result.html`. The missing capstone demo is intentionally deferred in `DOCS-TODO-BACKLOG.txt`; do not build it as part of a prose refresh. Leave the orphaned `examples/` and `chapter_Layout_Test/` folders noted in the backlog alone.
- Small fixes: the stale `@1.0.4` comment at `visual-examples/named-effects-ui.html:2636` (imports use 1.1.0); `introduction.html:79` links the rules on GitHub, consider the deployed `https://wix.github.io/interact/rules/` URLs. `what-is-a-trigger.html` says eight triggers, which stays correct while `scrollState` is deferred.
- Reconcile `apps/docs/README.md` with the actual chapter list, script ordering, checks, deployed paths and example imports. Verify published pins (currently Interact 2.8.8 and presets 1.1.0) separately from illustrative install snippets. Keep hand formatting. Follow the site's shared `?v=` bump procedure only if shared assets or examples change.
- Check all sidebar destinations, chapter anchors, previous/next links, encoded iframe paths and assets against the Pages copy set: `index.html`, `chapters-v2/`, `visual-examples/`, `design-system/docs/`. Verify the `/interact/docs/` subpath and redirect; avoid linking to repo-only files as local assets.
- Run `yarn dev:docs` over HTTP on port 4173. From `apps/docs/` run `node .claude/skills/visual-example-design/assets/vx-headers.mjs` and, for changed demos, `node .claude/skills/visual-example-design/assets/vx-verify.mjs <file>` with Chrome. Smoke-test desktop/mobile navigation, reduced motion and Code, Replay and Full screen on representative demos. Report any CDN or browser blockers.

## PR 5: agent rules (branch `docs/agent-rules-refresh`) — merged #450

- [packages/interact/rules/full-lean.md](packages/interact/rules/full-lean.md):
  - Already current (verify only): the reduced-motion section (lines 625-642) and pitfall (line 43).
  - Line 610: document the interaction-to-effect media and container condition merge.
  - Add `configIndex`.
  - Line 795: list the full `generate()` options in the Static API row.
  - Line 796: add `configIndex` to the `create` options.
  - Line 667: the FOUC example still uses the legacy `generate(config, true)`; switch it to the options bag used in the Plugins section.
- [packages/interact/rules/integration.md](packages/interact/rules/integration.md): update the `generate`/`create` signatures at lines 362-363 (`create` currently shows no options). Add `configIndex` (already in prose at lines 296-297), `Interact.use` with `defer`, `Interact.ready`, and `getRegisteredEffect` to the static API table.
- [packages/interact/rules/pointermove.md](packages/interact/rules/pointermove.md): already says `hitArea` defaults to `'root'` (lines 39-41); verify only.
- [packages/motion-presets/rules/presets/presets-main.md](packages/motion-presets/rules/presets/presets-main.md):
  - Rewrite the reduced-motion guidance (lines 358-360) around `reducedMotionPolicy`.
  - Add `suffix`, `parts`, the `MEDIA_*` names, the `/browser` entry point, and the `parseAngle`/`parseCssLength` conventions.
  - Fix the category table, which lists 4 categories instead of 5; mark background-scroll as experimental.
- Interact `validate.md`: keep the existing reduced-motion and named-parameter tables (lines 145-146, 243-250). Remove the stale "scroll-preset `range`" check at line 59. Fix the limitation at line 316 that says preset options are not validated: they are, once presets are registered on `Interact`; only unregistered `type` names go unchecked. Register before validation when checking preset options.
- `plugins.md`, `click.md` and `hover.md` already cover async plugins, replay, cleanup and the `activate`/`interest` triggers; verify only. Add a line to `click.md` and `hover.md` that `allowA11yTriggers` (default `true`) already layers keyboard/focus onto them. Check `viewenter.md` and `viewprogress.md` for replay and scrub wording.
- Motion `css-generation.md` (lines 40-48, 70-75): the descriptor still documents a `target` selector; change it to the optional `part` and show caller-built selectors and a complete SSR recipe. Preserve `target` inputs in `waapi.md` and `scrub-scenes.md`. Add `getRegisteredEffect` to the function map in `motion-main.md` (lines 101-113). Add `suffix` to `custom-effects.md` (parts are already covered); `sequences.md` is already free of the `context` argument (verify only). Check missing-part behavior. Compare all four preset category references with the barrels and schemas; cover experimental background-scroll in the index even without a dedicated guide.
- [scripts/generate-llms.mjs](scripts/generate-llms.mjs): replace the stale five-trigger summary (line 25), include plugins, reduced motion, validation and SplitText. `plugins.md` is not in `KNOWN_ORDER`, so it lands last under Optional; decide whether it belongs in `KNOWN_ORDER` and `DOCS_LINK_TITLES`.
- [scripts/generate-llms.spec.mjs](scripts/generate-llms.spec.mjs) asserts `'Five trigger types'` and "orders the current 7 files". Update it with the script. No CI job or root script runs it (`yarn test` covers packages only), so run `npx vitest run scripts/generate-llms.spec.mjs` explicitly. Then run `yarn generate:llms` and verify `llms.txt` and `llms-full.txt` include each Interact rule once in their respective index/body. Both outputs are ignored and generated in CI; commit source only. Do not emit `/rules/` URLs for Motion or preset files.

## PR 6: interactor skill (branch `docs/interactor-skill-refresh`)

- [skills/interactor/SKILL.md](skills/interactor/SKILL.md):
  - Add reduced motion to the frontmatter description.
  - Step 3 of the workflow: rely on the default collapse, and use `reducedMotionPolicy: '<effectId>'` or `'cancel'` for high-motion presets. Pass `generate()` the same options as `create()`.
  - Step 4: mention the `REDUCED_MOTION_*` codes and arrange preset registration in the validation environment before checking named parameters. Keep the existing no-shipped-validator invariant.
  - Add checklist items and an invariant: the policy is never set at the config root, duplicate interactions are only for actual effect swaps, and `generate()` gets the same `reducedMotionPolicy`/`forceReducedMotion`/`configIndex` as `create()`. The checklist currently has no reduced-motion item.
- [references/config-schema.md](skills/interactor/references/config-schema.md):
  - Bump the version stamp (lines 4-5, currently 2.5.1) to 2.8.x.
  - Remove the dead "Known doc bugs" table-of-contents entry (line 17).
  - Add `reducedMotionPolicy` to Interaction, effect, and SequenceConfig.
  - Add a new Reduced Motion section.
  - Add the media and container condition merge and the `generate()`/`create()`/`setup()` options, including `configIndex` and the reduced-motion options.
  - Add `use(..., { defer })` and `getRegisteredEffect`.
  - Fix the `forceReducedMotion` description at line 426: it applies the policy's reduced-motion outcome, not a blanket "reduced motion".
  - Add `forceReducedMotion` and `reducedMotionPolicy` to the `Interact.setup` block (lines 443-449).
- [references/triggers.md](skills/interactor/references/triggers.md) line 151: `hitArea` defaults to `'root'`.
- [references/presets.md](skills/interactor/references/presets.md):
  - Lines 154-155: mouse presets are scrub effects **without** `rangeStart`/`rangeEnd`.
  - Rewrite the accessibility section (lines 197-222) around `reducedMotionPolicy`.
  - Add the `/browser` CDN option.
- [references/validate.md](skills/interactor/references/validate.md): add the `REDUCED_MOTION_*` and `NAMED_EFFECT_*` codes and note that `SCROLL_RANGE` was removed. Line 118 contradicts line 38: preset params are validated when effects are registered; only unregistered names go unchecked.
- [references/motion-engine.md](skills/interactor/references/motion-engine.md) line 131: motion's `reducedMotion` versus interact's policy.
- [references/integration-recipes.md](skills/interactor/references/integration-recipes.md): `configIndex` for multi-config pages, the `@wix/motion-presets/browser` CDN option, and passing the reduced-motion options to `generate()`.
- [references/plugins.md](skills/interactor/references/plugins.md): keep existing async and deferred coverage; reconcile object identity, late targets, sibling waiting, replay exceptions and source-to-list attachment with `rules/plugins.md`.
- `examples/index.md` links (all 95) resolve against `examples/examples/**`; keep the paths. Check `evals/files/**` against the prompts. Scan runnable configs for obsolete names, options, links and conflicting trigger defaults; preserve intentionally incomplete starting fixtures and design-only examples.
- [evals/evals.json](skills/interactor/evals/evals.json):
  - Eval 2 (line 28): remove the tilt ranges from `expected_output`.
  - Eval 3 (lines 49 and 55): `SlideIn` takes `from: 'left'`.
  - Add a reduced-motion eval that checks the default collapse and a `reducedMotionPolicy` effectId swap.
- Parse the eval JSON, resolve fixture paths and run the changed cases against the revised skill. Verify the swap references a compatible registered effect definition, not a new interaction or root policy.
- Inspect the tracked `skills/interactor.skill` archive before rebuilding. Create a fresh temporary archive from the intended `interactor/` tree, excluding local artifacts. Compare its manifest and extracted contents with the reviewed source (including references, examples and eval fixtures), test integrity and only then replace the tracked archive. The current archive dates from 2026-09-06 and has no `evals/` tree. Leave installed copies untouched; in the PR description, note that `~/.claude/skills/interactor` copies are stale (today they differ only in `references/plugins.md`) and must be reinstalled by their owners.
