import type { InteractConfig } from '@wix/interact';
import { getComponent } from '@wix/interact-scenes';
import { getLesson, lessons, STEPS, type LessonDefinition, type StepId } from '../lessons';
import {
  addEffect,
  addInteraction,
  effectSlots,
  sameFocus,
  type Edit,
  type Focus,
} from '../model/draft';
import { isObj, pathKey, type ConfigPath } from '../model/paths';
import { checkConfig, parseConfigText, type ConfigIssue } from '../model/validate';

/** One lesson's work: its config and where the learner is in it. Kept per lesson. */
export interface LessonDraft {
  /** The config the preview runs and Copy exports. Always valid. */
  config: InteractConfig;
  step: StepId;
  focus: Focus;
  /** The fields the last edit wrote, which the JSON panel points at. */
  lastEdit: ConfigPath[];
  /** JSON typed in the editor that does not validate yet. The config keeps the last valid value. */
  jsonText?: string;
  jsonErrors?: string[];
  /** The same problems with where they are, so the lesson can send each to its step. */
  jsonIssues?: ConfigIssue[];
}

export type JsonMode = 'field' | 'edit';

/** What a click on the preview picks while Pick is on: the source or the effect's target. */
export type PickRole = 'source' | 'target';

/** The step each pick role belongs to. Pick only runs on its own step. */
export const PICK_STEP: Record<PickRole, StepId> = { source: 'trigger', target: 'target' };

export interface LearnState {
  lessonId: string;
  lesson: LessonDefinition | undefined;
  draft: LessonDraft;
  /** Whether the JSON panel shows. Preview settings like this one are not saved. */
  codeOpen: boolean;
  /** `field` shows the config with the last change marked; `edit` makes it editable. */
  jsonMode: JsonMode;
  forceReducedMotion: boolean;
  /**
   * The page setting `Interact.allowA11yTriggers`, which runs `hover` as `interest` and `click`
   * as `activate`. On by default; lessons turn it off to show what the config alone promises.
   * A preview setting: it is never part of the config.
   */
  allowA11yTriggers: boolean;
  /** Whether clicks on the preview pick an element, and for what. The preview pauses meanwhile. */
  picking: PickRole | null;
}

/**
 * What a change touched. Only `config` and `runtime` rebuild the preview, so moving between
 * steps never restarts playback.
 */
export type ChangeKind = 'config' | 'step' | 'focus' | 'json' | 'view' | 'runtime' | 'lesson';

export interface ChangeDetail {
  kind: ChangeKind;
}

export const STORAGE_KEY = 'interact-learn:v1';

const MAX_UNDO = 100;
/** Edits of the same fields closer together than this undo as one: typing, spinning a number. */
export const COALESCE_MS = 800;

/** What Undo puts back. The step is not part of it: undoing never moves the lesson. */
interface Snapshot {
  config: InteractConfig;
  focus: Focus;
  lastEdit: ConfigPath[];
}

/** One lesson's undo history. Kept for the visit only, never saved. */
interface History {
  undo: Snapshot[];
  redo: Snapshot[];
  lastKey?: string;
  lastTime?: number;
}

/** How a config change enters the history: `key` coalesces repeats of the same edit. */
interface UndoEntry {
  key?: string;
}

function starterConfig(lessonId: string): InteractConfig {
  const starter = getComponent(lessonId)?.starter;
  return starter ? structuredClone(starter) : { interactions: [] };
}

function freshDraft(lessonId: string): LessonDraft {
  const config = starterConfig(lessonId);
  return {
    config,
    step: 'trigger',
    // The first effect, wherever the starter keeps it: some run theirs in a sequence.
    focus: clampFocus(config, { interaction: 0, effect: 0 }),
    lastEdit: [],
  };
}

function isDraft(value: unknown): value is LessonDraft {
  if (!isObj(value) || !isObj(value.config) || !Array.isArray(value.config.interactions))
    return false;
  const focus = value.focus;
  return (
    STEPS.includes(value.step as StepId) &&
    isObj(focus) &&
    Number.isInteger(focus.interaction) &&
    Number.isInteger(focus.effect) &&
    (focus.sequence === undefined || Number.isInteger(focus.sequence)) &&
    Array.isArray(value.lastEdit)
  );
}

/**
 * Keeps the focus on an effect that exists: the same one, else the nearest in the same list
 * (the interaction's `effects`, or the same sequence), else the interaction's first.
 */
function clampFocus(config: InteractConfig, focus: Focus): Focus {
  const count = config.interactions.length;
  const interaction = Math.min(Math.max(0, focus.interaction), Math.max(0, count - 1));
  const slots = effectSlots(config, interaction);
  const wanted = { ...focus, interaction };
  if (slots.some((slot) => sameFocus(slot, wanted)))
    return interaction === focus.interaction ? focus : wanted;
  const group = slots.filter((slot) => slot.sequence === focus.sequence);
  const next = group.length
    ? group[Math.min(Math.max(0, focus.effect), group.length - 1)]
    : (slots[0] ?? { interaction, effect: 0 });
  return sameFocus(next, focus) ? focus : next;
}

export class LearnStore extends EventTarget {
  private state: LearnState;
  private drafts = new Map<string, LessonDraft>();
  private histories = new Map<string, History>();

  constructor(private storage: Storage | null = null) {
    super();
    const saved = this.load();
    const lessonId = getLesson(saved.lessonId ?? '') ? saved.lessonId! : lessons[0].id;
    this.state = {
      lessonId,
      lesson: getLesson(lessonId),
      draft: this.draftFor(lessonId),
      codeOpen: true,
      jsonMode: 'field',
      forceReducedMotion: false,
      allowA11yTriggers: true,
      picking: null,
    };
  }

  getState(): Readonly<LearnState> {
    return this.state;
  }

  private load(): { lessonId?: string } {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : undefined;
      if (!isObj(saved)) return {};
      for (const [id, draft] of Object.entries(isObj(saved.drafts) ? saved.drafts : {})) {
        // A saved config runs straight away, so it gets the same check as typed JSON.
        if (!getLesson(id) || !isDraft(draft)) continue;
        if (!parseConfigText(JSON.stringify(draft.config)).ok) continue;
        const pending =
          typeof draft.jsonText === 'string' ? parseConfigText(draft.jsonText) : undefined;
        this.drafts.set(id, {
          ...draft,
          focus: clampFocus(draft.config, draft.focus),
          jsonText: pending && !pending.ok ? draft.jsonText : undefined,
          jsonErrors: pending && !pending.ok ? pending.errors : undefined,
          jsonIssues: pending && !pending.ok ? pending.issues : undefined,
        });
      }
      return { lessonId: typeof saved.lessonId === 'string' ? saved.lessonId : undefined };
    } catch {
      return {};
    }
  }

  private save(): void {
    try {
      const drafts = Object.fromEntries(
        [...this.drafts].map(([id, { jsonErrors: _errors, jsonIssues: _issues, ...draft }]) => [
          id,
          draft,
        ]),
      );
      this.storage?.setItem(STORAGE_KEY, JSON.stringify({ lessonId: this.state.lessonId, drafts }));
    } catch {
      // Storage full or unavailable: edits still live for this visit.
    }
  }

  private draftFor(lessonId: string): LessonDraft {
    let draft = this.drafts.get(lessonId);
    if (!draft) {
      draft = freshDraft(lessonId);
      this.drafts.set(lessonId, draft);
    }
    return draft;
  }

  private emit(kind: ChangeKind): void {
    this.dispatchEvent(new CustomEvent<ChangeDetail>('change', { detail: { kind } }));
  }

  private get history(): History {
    const id = this.state.lessonId;
    let history = this.histories.get(id);
    if (!history) {
      history = { undo: [], redo: [] };
      this.histories.set(id, history);
    }
    return history;
  }

  get canUndo(): boolean {
    return !!this.histories.get(this.state.lessonId)?.undo.length;
  }

  get canRedo(): boolean {
    return !!this.histories.get(this.state.lessonId)?.redo.length;
  }

  /**
   * Notes the draft as it was before a config change. Changes that are not to the config
   * (steps, focus, views) never enter the history, but they end coalescing, so the next edit
   * of the same field undoes on its own.
   */
  private record(next: InteractConfig | undefined, record: UndoEntry | undefined): void {
    const history = this.history;
    const { config, focus, lastEdit } = this.state.draft;
    if (!record || next === undefined || next === config) {
      history.lastKey = undefined;
      return;
    }
    const now = Date.now();
    const coalesce =
      record.key !== undefined &&
      record.key === history.lastKey &&
      now - (history.lastTime ?? 0) < COALESCE_MS;
    if (!coalesce) {
      history.undo.push({ config, focus, lastEdit });
      if (history.undo.length > MAX_UNDO) history.undo.shift();
    }
    history.redo = [];
    history.lastKey = record.key;
    history.lastTime = now;
  }

  private setDraft(patch: Partial<LessonDraft>, kind: ChangeKind, record?: UndoEntry): void {
    this.record(patch.config, record);
    const draft = { ...this.state.draft, ...patch };
    draft.focus = clampFocus(draft.config, draft.focus);
    this.drafts.set(this.state.lessonId, draft);
    // Pick belongs to one step of one interaction; moving away from either ends it.
    const { picking } = this.state;
    const keepPicking =
      picking &&
      PICK_STEP[picking] === draft.step &&
      sameFocus(draft.focus, this.state.draft.focus);
    this.state = { ...this.state, draft, picking: keepPicking ? picking : null };
    this.save();
    this.emit(kind);
  }

  private setView(patch: Partial<LearnState>, kind: ChangeKind): void {
    this.history.lastKey = undefined;
    this.state = { ...this.state, ...patch };
    this.emit(kind);
  }

  /** Opens a lesson where the learner left it. Its draft is never reset by switching. */
  openLesson(id: string): void {
    if (!getLesson(id) || id === this.state.lessonId) return;
    this.history.lastKey = undefined;
    const incoming = this.histories.get(id);
    if (incoming) incoming.lastKey = undefined;
    this.state = {
      ...this.state,
      lessonId: id,
      lesson: getLesson(id),
      draft: this.draftFor(id),
      picking: null,
      // A page setting one lesson turned off is not the next lesson's starting point.
      allowA11yTriggers: true,
    };
    this.save();
    this.emit('lesson');
  }

  goTo(step: StepId): void {
    if (step !== this.state.draft.step) this.setDraft({ step }, 'step');
  }

  next(): void {
    const i = STEPS.indexOf(this.state.draft.step);
    if (i < STEPS.length - 1) this.goTo(STEPS[i + 1]);
  }

  back(): void {
    const i = STEPS.indexOf(this.state.draft.step);
    if (i > 0) this.goTo(STEPS[i - 1]);
  }

  setFocus(focus: Focus): void {
    const next = clampFocus(this.state.draft.config, focus);
    if (!sameFocus(next, this.state.draft.focus)) this.setDraft({ focus: next }, 'focus');
  }

  /**
   * Applies a guided edit when the result validates, and returns the validator's errors
   * otherwise: the draft, and so the preview, keep the last valid config. Repeated edits of the
   * same fields coalesce into one undo step. A pending invalid JSON text is kept, not overwritten.
   */
  apply(edit: Edit, focus?: Focus, record: UndoEntry = { key: editKey(edit) }): string[] {
    if (edit.config === this.state.draft.config) {
      if (focus) this.setFocus(focus);
      return [];
    }
    const result = checkConfig(edit.config);
    if (!result.ok) return result.errors;
    this.setDraft(
      { config: edit.config, lastEdit: edit.paths, ...(focus ? { focus } : {}) },
      'config',
      record,
    );
    return [];
  }

  /**
   * Puts back the config before the last edit, with the effect it was about. The step stays:
   * undo is about the config, not about where the learner is. JSON that did not validate is
   * dropped with it, since it was typed over the config being undone.
   */
  undo(): void {
    this.travel('undo');
  }

  redo(): void {
    this.travel('redo');
  }

  private travel(direction: 'undo' | 'redo'): void {
    const history = this.history;
    const [from, to] =
      direction === 'undo' ? [history.undo, history.redo] : [history.redo, history.undo];
    const target = from.pop();
    if (!target) return;
    const { config, focus, lastEdit } = this.state.draft;
    to.push({ config, focus, lastEdit });
    history.lastKey = undefined;
    this.setDraft(
      { ...target, jsonText: undefined, jsonErrors: undefined, jsonIssues: undefined },
      'config',
    );
  }

  /**
   * Makes or undoes one of the lesson's exercises. An exercise the draft can no longer take
   * (`undefined` from the lesson) changes nothing; the lesson says so.
   */
  exercise(id: string, undo = false): boolean {
    const exercise = this.state.lesson?.exercises.find((e) => e.id === id);
    if (!exercise) return false;
    const { config } = this.state.draft;
    const edit = undo ? exercise.revert(config) : exercise.apply(config);
    if (!edit) return false;
    return !this.apply(edit, edit.focus, {}).length;
  }

  /** JSON typed in the editor: applied when valid, otherwise kept aside with its errors. */
  setJsonText(text: string, record: UndoEntry = { key: 'json' }): boolean {
    const result = parseConfigText(text);
    if (result.ok) {
      this.setDraft(
        {
          config: result.config,
          lastEdit: [],
          jsonText: undefined,
          jsonErrors: undefined,
          jsonIssues: undefined,
        },
        'config',
        record,
      );
      return true;
    }
    this.setDraft({ jsonText: text, jsonErrors: result.errors, jsonIssues: result.issues }, 'json');
    return false;
  }

  /**
   * A config from a file, checked as typed JSON is: a valid one replaces the draft as one undo
   * step of its own; one that does not validate opens in Edit JSON with its problems, and the
   * preview keeps the config it runs.
   */
  importJson(text: string): boolean {
    const ok = this.setJsonText(text, {});
    if (!ok) this.setJsonMode('edit');
    return ok;
  }

  /** Drops JSON that did not validate and shows the config that is running again. */
  discardJsonText(): void {
    if (this.state.draft.jsonText !== undefined)
      this.setDraft({ jsonText: undefined, jsonErrors: undefined, jsonIssues: undefined }, 'json');
  }

  /** Back to the scene's starter config and the first step. Only on an explicit request. */
  reset(): void {
    this.setDraft(
      {
        ...freshDraft(this.state.lessonId),
        jsonText: undefined,
        jsonErrors: undefined,
        jsonIssues: undefined,
      },
      'config',
      {},
    );
  }

  /** An empty config on the same scene, to build an interaction from nothing. */
  startBlank(): void {
    this.setDraft(
      {
        config: { interactions: [] },
        step: 'trigger',
        focus: { interaction: 0, effect: 0 },
        lastEdit: [],
        jsonText: undefined,
        jsonErrors: undefined,
        jsonIssues: undefined,
      },
      'config',
      {},
    );
  }

  /** Appends an interaction and walks the steps through it from the start. */
  addInteraction(): void {
    const lesson = this.state.lesson;
    if (!lesson) return;
    const edit = addInteraction(this.state.draft.config, lesson);
    if (!edit.paths.length) return;
    this.setDraft(
      { config: edit.config, lastEdit: edit.paths, focus: edit.focus, step: 'trigger' },
      'config',
      {},
    );
  }

  addEffect(): void {
    const lesson = this.state.lesson;
    if (!lesson) return;
    const edit = addEffect(this.state.draft.config, this.state.draft.focus, lesson);
    if (!edit.paths.length) return;
    this.setDraft({ config: edit.config, lastEdit: edit.paths, focus: edit.focus }, 'config', {});
  }

  toggleCode(open = !this.state.codeOpen): void {
    if (open !== this.state.codeOpen) this.setView({ codeOpen: open }, 'view');
  }

  setJsonMode(jsonMode: JsonMode): void {
    if (jsonMode !== this.state.jsonMode) this.setView({ jsonMode, codeOpen: true }, 'view');
  }

  /** Starts picking on the preview for the current step's role, or stops with `null`. */
  setPicking(picking: PickRole | null): void {
    if (picking && PICK_STEP[picking] !== this.state.draft.step) return;
    if (picking !== this.state.picking) this.setView({ picking }, 'view');
  }

  setA11yTriggers(allowA11yTriggers: boolean): void {
    if (allowA11yTriggers !== this.state.allowA11yTriggers)
      this.setView({ allowA11yTriggers }, 'runtime');
  }

  setReducedMotion(forceReducedMotion: boolean): void {
    if (forceReducedMotion !== this.state.forceReducedMotion)
      this.setView({ forceReducedMotion }, 'runtime');
  }
}

/** Edits that write the same fields share a key, so typing in one field undoes as one step. */
function editKey(edit: Edit): string | undefined {
  // A removal writes no field to point at: two removals in a row are two steps.
  return edit.paths.length ? `edit:${edit.paths.map(pathKey).join('|')}` : undefined;
}

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export const store = new LearnStore(browserStorage());
