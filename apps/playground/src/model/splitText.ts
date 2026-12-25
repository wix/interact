import type { Obj } from './entities';

export const SPLIT_TYPES = ['chars', 'words', 'lines', 'sentences'] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

/** The class SplitText puts on each part, which effect selectors target. */
export const SPLIT_CLASSES: Record<SplitType, string> = {
  chars: '.split-c',
  words: '.split-w',
  lines: '.split-l',
  sentences: '.split-s',
};

const PART_CLASS = /\.split-([cwls])(?![\w-])/g;
const TYPE_BY_LETTER: Record<string, SplitType> = {
  c: 'chars',
  w: 'words',
  l: 'lines',
  s: 'sentences',
};

export function splitTypes(value: unknown): SplitType[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  return list.filter((t): t is SplitType => t in SPLIT_CLASSES);
}

/**
 * The part a selector should target once the split changes from `before` to `after`, or
 * `undefined` to leave it. A part that is still produced stays. A part that no longer exists
 * moves to the only part left, or else to the only part added.
 */
function replacementFor(
  type: SplitType,
  before: SplitType[],
  after: SplitType[],
): SplitType | undefined {
  if (after.includes(type)) return undefined;
  if (after.length === 1) return after[0];
  const added = after.filter((t) => !before.includes(t));
  return added.length === 1 ? added[0] : undefined;
}

function retargetSelector(selector: unknown, before: SplitType[], after: SplitType[]) {
  if (typeof selector !== 'string') return selector;
  return selector.replace(PART_CLASS, (match, letter: string) => {
    const next = replacementFor(TYPE_BY_LETTER[letter], before, after);
    return next ? SPLIT_CLASSES[next] : match;
  });
}

function retargetEffects(effects: unknown, before: SplitType[], after: SplitType[]) {
  if (!Array.isArray(effects)) return { value: effects, changed: false };
  let changed = false;
  const value = effects.map((effect: Obj) => {
    if (!effect || typeof effect.selector !== 'string') return effect;
    const selector = retargetSelector(effect.selector, before, after);
    if (selector === effect.selector) return effect;
    changed = true;
    return { ...effect, selector };
  });
  return { value: changed ? value : effects, changed };
}

/**
 * Fields of an interaction to write together with a new `$splitText.type`, so the effects and
 * inline sequences that targeted the old parts (`.split-w`) target the new ones (`.split-c`).
 * Shared sequences and effect definitions are left alone: other interactions may use them.
 */
export function retargetSplitParts(interaction: Obj, beforeType: unknown, afterType: unknown): Obj {
  const before = splitTypes(beforeType);
  const after = splitTypes(afterType);
  const patch: Obj = {};
  if (!after.length) return patch;

  const effects = retargetEffects(interaction.effects, before, after);
  if (effects.changed) patch.effects = effects.value;

  if (Array.isArray(interaction.sequences)) {
    let changed = false;
    const sequences = interaction.sequences.map((sequence: Obj) => {
      if (!sequence || sequence.sequenceId) return sequence;
      const result = retargetEffects(sequence.effects, before, after);
      if (!result.changed) return sequence;
      changed = true;
      return { ...sequence, effects: result.value };
    });
    if (changed) patch.sequences = sequences;
  }
  return patch;
}
