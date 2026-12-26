import type { StepId } from '../lessons';
import { ADDRESS_FIELDS, type Focus } from './draft';
import { getAt, isObj, type ConfigPath } from './paths';

/** Where a config problem is taught: the step, the effect it is about, and its control. */
export interface IssueRoute {
  step: StepId;
  /** The interaction and effect the problem is in, when the path names one. */
  focus?: Focus;
  /** The control that edits the field, when the step has one for it. */
  control?: string;
}

const TRIGGER_CONTROLS: Record<string, string> = {
  trigger: 'trigger-event',
  key: 'trigger-source',
  selector: 'trigger-source',
  listContainer: 'trigger-source',
  listItemSelector: 'trigger-source',
};

const PARAM_CONTROLS: Record<string, string> = {
  threshold: 'param-threshold',
  inset: 'param-inset',
  hitArea: 'param-hit-area',
  axis: 'param-axis',
  effectId: 'param-effect-id',
};

const EFFECT_CONTROLS: Record<string, string> = {
  duration: 'duration',
  easing: 'easing',
  delay: 'delay',
  iterations: 'iterations',
  alternate: 'alternate',
  reversed: 'reversed',
  fill: 'fill',
  triggerType: 'trigger-type',
  rangeStart: 'range-start-name',
  rangeEnd: 'range-end-name',
  namedEffect: 'preset-type',
  stateAction: 'state-action',
  centeredToTarget: 'centered',
  transitionDuration: 'smooth-duration',
  transitionEasing: 'smooth-easing',
  reducedMotionPolicy: 'policy-effect',
};

const SEQUENCE_CONTROLS: Record<string, string> = {
  offset: 'sequence-offset',
  delay: 'sequence-delay',
  offsetEasing: 'sequence-offset-easing',
  triggerType: 'sequence-trigger-type',
  reducedMotionPolicy: 'policy-sequence',
};

const ADDRESS = new Set<string>(ADDRESS_FIELDS);

/** The step and control for a field of an effect at `focus`. */
function effectRoute(field: unknown, focus: Focus): IssueRoute {
  if (typeof field === 'string' && ADDRESS.has(field))
    return { step: 'target', focus, control: 'target-element' };
  const control = typeof field === 'string' ? EFFECT_CONTROLS[field] : undefined;
  return { step: 'effect', focus, ...(control ? { control } : {}) };
}

/** The first effect that uses a shared effect, so its step can show the problem. */
function firstUse(config: unknown, effectId: string): Focus | undefined {
  const interactions = getAt(config, ['interactions']);
  if (!Array.isArray(interactions)) return undefined;
  for (const [i, interaction] of interactions.entries()) {
    if (!isObj(interaction)) continue;
    const effects = Array.isArray(interaction.effects) ? interaction.effects : [];
    const j = effects.findIndex((e) => isObj(e) && e.effectId === effectId);
    if (j >= 0) return { interaction: i, effect: j };
    const sequences = Array.isArray(interaction.sequences) ? interaction.sequences : [];
    for (const [s, sequence] of sequences.entries()) {
      const inner = isObj(sequence) && Array.isArray(sequence.effects) ? sequence.effects : [];
      const k = inner.findIndex((e) => isObj(e) && e.effectId === effectId);
      if (k >= 0) return { interaction: i, effect: k, sequence: s };
    }
  }
  return undefined;
}

/**
 * The lesson step that teaches the field a validation problem is in. `config` is the value that
 * was refused, so a shared effect's problem goes to the first effect using it there. Problems
 * with the whole config, or with parts the steps do not edit, have no route: the JSON panel
 * lists them alone.
 */
export function routeIssue(config: unknown, path: ConfigPath): IssueRoute | undefined {
  const [root, a, b, c, d, e, f] = path;
  if (root === 'conditions') return { step: 'effect' };
  if (root === 'effects' && typeof a === 'string') {
    const focus = firstUse(config, a);
    const route = focus ? effectRoute(b, focus) : { step: 'effect' as const };
    return route;
  }
  if (root !== 'interactions' || typeof a !== 'number') return undefined;
  const interaction = { interaction: a, effect: 0 };
  if (typeof b === 'string' && TRIGGER_CONTROLS[b])
    return { step: 'trigger', focus: interaction, control: TRIGGER_CONTROLS[b] };
  if (b === 'params') {
    const control = typeof c === 'string' ? PARAM_CONTROLS[c] : undefined;
    return { step: 'trigger', focus: interaction, ...(control ? { control } : {}) };
  }
  if (b === '$splitText') return { step: 'target', focus: interaction };
  if (b === 'reducedMotionPolicy')
    return { step: 'effect', focus: interaction, control: 'policy-interaction' };
  if (b === 'conditions') return { step: 'effect', focus: interaction };
  if (b === 'effects' && typeof c === 'number')
    return effectRoute(d, { interaction: a, effect: c });
  if (b === 'sequences' && typeof c === 'number') {
    if (d === 'effects' && typeof e === 'number')
      return effectRoute(f, { interaction: a, effect: e, sequence: c });
    const control = typeof d === 'string' ? SEQUENCE_CONTROLS[d] : undefined;
    return {
      step: 'effect',
      focus: { interaction: a, effect: 0, sequence: c },
      ...(control ? { control } : {}),
    };
  }
  return undefined;
}

export interface RoutedIssue {
  text: string;
  route?: IssueRoute;
}

/** A refused JSON text's problems, each with the step that teaches its field, if any. */
export function routeIssues(
  jsonText: string | undefined,
  issues: readonly { text: string; path: ConfigPath }[] | undefined,
): RoutedIssue[] {
  if (jsonText === undefined || !issues) return [];
  let refused: unknown;
  try {
    refused = JSON.parse(jsonText);
  } catch {
    refused = undefined;
  }
  return issues.map(({ text, path }) => ({ text, route: routeIssue(refused, path) }));
}
