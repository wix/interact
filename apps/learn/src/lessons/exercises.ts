import type { InteractConfig } from '@wix/interact';
import {
  interactionAt,
  sceneKeyFor,
  setTarget,
  setTrigger,
  targetRef,
  type Focus,
} from '../model/draft';
import type { Exercise, ExerciseEdit, StepId } from './types';

/** The words every exercise has, whatever it changes. */
interface ExerciseText {
  id: string;
  step: StepId;
  prompt: string;
  action: string;
  expected: string;
  undo: string;
}

/** An edit that wrote nothing is one the draft could not take. */
function made(edit: ExerciseEdit, focus?: Focus): ExerciseEdit | undefined {
  return edit.paths.length ? { ...edit, focus: edit.focus ?? focus } : undefined;
}

/** Points one effect at another scene element, and back. */
export function retarget(
  text: ExerciseText,
  componentId: string,
  focus: Focus,
  from: string,
  to: string,
): Exercise {
  const at = (config: InteractConfig) => sceneKeyFor(componentId, targetRef(config, focus))?.key;
  return {
    ...text,
    done: (config) => at(config) === to,
    apply: (config) =>
      at(config) === from ? made(setTarget(config, focus, componentId, to), focus) : undefined,
    revert: (config) =>
      at(config) === to ? made(setTarget(config, focus, componentId, from), focus) : undefined,
  };
}

/** Switches an interaction between two of the pointer and press triggers. */
export function switchTrigger(
  text: ExerciseText,
  focus: Focus,
  from: string,
  to: string,
): Exercise {
  const at = (config: InteractConfig) => interactionAt(config, focus)?.trigger;
  return {
    ...text,
    done: (config) => at(config) === to,
    apply: (config) =>
      at(config) === from ? made(setTrigger(config, focus, to), focus) : undefined,
    revert: (config) =>
      at(config) === to ? made(setTrigger(config, focus, from), focus) : undefined,
  };
}
