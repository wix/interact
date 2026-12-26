# Learn app: open choices and gaps

The guided interaction builder plan (plan 3 of 3) is built: the app, the shared scene library,
the card lesson end to end, the layout, a lesson per scene, the taught options without JSON,
and verification. This file records the decisions to revisit and the known gaps. Remove
entries once they are settled. The behaviour itself is described in [SPEC.md](SPEC.md).

## Choices to revisit

- **JSON problems route by path shape, not by the validator's meaning.** `routeIssue()` reads
  the path a problem sits at: interaction address, trigger and `params` go to Trigger; effect
  address and `$splitText` go to Target; the rest goes to Effect. Effects are a Zod union, so
  most wrong effect values are reported on the effect as a whole. Those reach the right
  effect's Effect step, but no particular control. Routing to the field would need the
  validator to report union members' own paths.
- **A refused JSON text routes against itself.** Routes are worked out on the text that was
  refused, and focus goes to the same interaction and effect in the running config. If the text
  reorders interactions, that can be a different one. The step's note quotes the JSON path, so
  the learner can still tell.
- **Guided edits refuse; JSON keeps a draft.** A guided edit that would not validate is never
  made, and its control keeps the refused value with the message. JSON text that does not
  validate is kept aside. The playground keeps invalid inspector edits editable and runs the
  last valid preview. Learn refuses, because a lesson step should never show a config it
  cannot run.
- **Import has no Export file.** Copy config is the export: the lesson ends in a paste into
  a page or the playground. A download button would duplicate the playground's.
- **No suspended preview state.** The playground tears its preview down while the gallery
  hides the stage. In learn the stage is always on screen while a lesson is open, and Pick
  stops and remounts it, so there is nothing to suspend.
- **`allowA11yTriggers` is simulated per lesson.** It is a page-wide setting the config cannot
  carry. The nav-menu lesson turns it off to show what the config alone promises, and it
  comes back on with the next lesson.

## Known gaps

- **Docs navigation does not link to the app.** The plan asked for a "start here" link from
  the places that send people to the playground. The website's landing and examples pages do
  that. `apps/docs` does not link to the playground either, so there was no entry to mirror.
- **The control-coverage test is slow.** `verify.test.ts` walks every interaction, effect slot
  and step of `everyField` with every section open, which takes about 15 s of the suite. That
  is acceptable for now. If it grows, sample one slot per effect kind instead.
- **The browser pass is a script, not a suite.** The Playwright checks in the spec's
  acceptance list were run against a served build. They are not checked in, because the repo
  has no browser test runner for the apps. The playground has the same gap.
- **The learn bundle is about 500 kB.** The presets, the validator and Zod are bundled whole,
  as in the playground. Code-splitting the validator is the obvious first step.
