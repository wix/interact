// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { InteractConfig } from '@wix/interact';
import { validateInteractConfig } from '@wix/interact-validate';
import { validateSplitTextPluginConfig } from '@wix/interact-validate/splittext';
import { components, getComponent, matchReport, type ElementAddress } from '@wix/interact-scenes';
import { lessons } from '.';
import {
  effectSlots,
  labelFor,
  plainConfig,
  sceneKeyFor,
  sentence,
  setSource,
  setTarget,
  targetRef,
  type Focus,
} from '../model/draft';
import { getAt } from '../model/paths';
import { LearnStore } from '../store/LearnStore';

const starter = (id: string) => structuredClone(getComponent(id)!.starter!) as InteractConfig;

function words(config: InteractConfig, id: string, focus: Focus): string {
  const lesson = lessons.find((l) => l.id === id);
  return sentence(config, lesson, id, focus)
    .map((part) => (typeof part === 'string' ? part : part.text))
    .join('');
}

/** Config errors, and those of every `$splitText` in it, which the SplitText plugin reads. */
function errors(config: InteractConfig) {
  const split = config.interactions.flatMap((i) => {
    const result =
      i.$splitText === undefined ? undefined : validateSplitTextPluginConfig(i.$splitText);
    return result && !result.ok ? result.errors : [];
  });
  return [...validateInteractConfig(config).errors.filter((e) => e.severity === 'error'), ...split];
}

describe('the lessons', () => {
  it('attach one lesson to each shared scene, in pairs', () => {
    expect(lessons.map((l) => l.id).sort()).toEqual(components.map((c) => c.id).sort());
    expect(lessons.map((l) => l.group)).toEqual([
      'Card and navigation',
      'Card and navigation',
      'Header and carousel',
      'Header and carousel',
      'List and grid',
      'List and grid',
      'Hero and figure',
      'Hero and figure',
    ]);
  });

  describe.each(lessons.map((lesson) => [lesson.id, lesson] as const))('%s', (id, lesson) => {
    const keys = getComponent(id)!.keys.map((k) => k.key);

    it('names only elements its scene has', () => {
      for (const key of [
        ...Object.keys(lesson.labels ?? {}),
        ...(lesson.sources ?? []),
        ...(lesson.targets ?? []),
        lesson.newInteraction.source,
        ...lesson.newInteraction.targets,
      ])
        expect(keys, key).toContain(key);
    });

    it('opens on the first effect of a valid starter, wherever the starter keeps it', () => {
      const config = starter(id);
      expect(errors(config)).toEqual([]);
      const store = new LearnStore(null);
      store.openLesson(id);
      const { draft } = store.getState();
      expect(effectSlots(config, 0)[0]).toEqual(draft.focus);
      expect(words(config, id, draft.focus)).not.toMatch(/nothing|Add an effect/);
    });

    it('finds the starter targets in the scene, or says SplitText makes them', () => {
      const config = starter(id);
      config.interactions.forEach((_, i) => {
        for (const slot of effectSlots(config, i)) {
          const report = matchReport(id, targetRef(config, slot) as ElementAddress);
          expect(['matches', 'runtime'], JSON.stringify(slot)).toContain(report.kind);
        }
        const source = matchReport(id, config.interactions[i] as ElementAddress);
        expect(source.kind).toBe('matches');
      });
    });

    it('moves to every target and source it offers, with a valid config the scene matches', () => {
      const config = starter(id);
      const focus = effectSlots(config, 0)[0];
      const targets = lesson.targets ?? keys;
      const sources = lesson.sources ?? keys;
      for (const key of targets) {
        const edit = setTarget(config, focus, id, key);
        expect(errors(edit.config), key).toEqual([]);
        const ref = targetRef(edit.config, focus)!;
        expect(sceneKeyFor(id, ref)?.key, key).toBe(key);
        expect(matchReport(id, ref as ElementAddress).kind, key).toBe('matches');
        expect(words(edit.config, id, focus), key).toContain(labelFor(lesson, id, ref));
        // The field the step writes is what the JSON panel marks.
        for (const path of edit.paths) expect(getAt(edit.config, path), key).toBeDefined();
      }
      for (const key of sources) {
        const edit = setSource(config, focus, id, key);
        expect(errors(edit.config), key).toEqual([]);
        const ref = edit.config.interactions[0] as unknown as Record<string, unknown>;
        expect(matchReport(id, ref as ElementAddress).kind, key).toBe('matches');
        expect(words(edit.config, id, focus), key).toContain(labelFor(lesson, id, ref));
      }
    });

    it.each(lesson.exercises.map((e) => [e.id, e] as const))(
      'exercise %s changes real config values and puts them back',
      (_, exercise) => {
        const before = starter(id);
        expect(exercise.done(before)).toBe(false);
        expect(exercise.revert(before)).toBeUndefined();

        const made = exercise.apply(before)!;
        expect(made).toBeDefined();
        expect(errors(made.config)).toEqual([]);
        expect(exercise.done(made.config)).toBe(true);
        expect(made.paths.length).toBeGreaterThan(0);
        for (const path of made.paths) {
          const value = getAt(made.config, path);
          expect(value, path.join('.')).toBeDefined();
          expect(JSON.stringify(value)).not.toBe(JSON.stringify(getAt(before, path)));
        }
        if (made.focus)
          expect(effectSlots(made.config, made.focus.interaction)).toContainEqual(made.focus);
        // Applying twice is refused rather than stacked.
        expect(exercise.apply(made.config)).toBeUndefined();

        const back = exercise.revert(made.config)!;
        expect(errors(back.config)).toEqual([]);
        expect(exercise.done(back.config)).toBe(false);
        expect(plainConfig(back.config)).toEqual(plainConfig(before));
      },
    );
  });
});
