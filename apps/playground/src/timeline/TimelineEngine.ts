import type { InteractConfig, Interaction } from '@wix/interact';
import { cssEasings, getJsEasing } from '@wix/motion';
import { splitTextPlugin } from '@wix/splittext/plugin';
import { getAllPresets, getPreset } from '../interact/preset-registry';
import {
  keyElement,
  resolveElements,
  targetsForSource,
  type ElementAddress,
} from '@wix/interact-scenes';
import { effectKind, resolveNode, type Obj, type Selection } from '../model/entities';
import type { ConfigPath } from '../model/paths';
import { SPLIT_TEXT_FIELD } from '../model/validation';

const cssEasingMap = cssEasings as Record<string, string>;

function resolveCssEasing(easing: unknown): string {
  if (typeof easing !== 'string' || !easing) return 'linear';
  if (cssEasingMap[easing]) return cssEasingMap[easing];
  if (/^(linear|ease|cubic-bezier|steps)/.test(easing)) return easing;
  return 'linear';
}

/**
 * How a track is shown: on the time ruler, on the 0–100% progress ruler for scroll and pointer
 * effects, or as a labelled row when simulating it would mislead.
 */
export type TrackMode = 'time' | 'scrub' | 'live';

export interface TrackInfo {
  trackId: string;
  /** Where the effect lives in the config, for selecting it from the timeline. */
  selection: Selection;
  label: string;
  /** Why a live-only track is not simulated, or a caveat about the simulation. */
  note?: string;
  targets: Element[];
  delay: number;
  duration: number;
  keyframes: Keyframe[];
  easing: string;
  iterations: number;
  direction: PlaybackDirection;
  fill: FillMode;
  composite?: CompositeOperation;
  mode: TrackMode;
  /** The motion part an effect animates inside its target, such as a background layer. */
  part?: string;
  group?: string;
}

type TickCallback = (timeMs: number) => void;

/** Scroll and pointer effects run over progress; one "millisecond" here is 0.1% of it. */
export const PROGRESS_SPAN = 1000;
const INFINITE_PREVIEW_ITERATIONS = 3;
const SEQUENCE_TRIGGERS = new Set([
  'hover',
  'click',
  'interest',
  'activate',
  'viewEnter',
  'animationEnd',
]);

interface AnimData {
  keyframes: Keyframe[];
  label?: string;
  easing?: string;
  duration?: number;
  delay?: number;
  part?: string;
}

interface EffectPlan {
  data: AnimData[];
  note?: string;
  live?: string;
}

function presetAnimations(effect: Obj, mode: TrackMode): EffectPlan {
  const named = effect.namedEffect as Obj;
  const type = String(named.type ?? '');
  const entry = getPreset(type);
  if (entry?.category === 'Mouse')
    return {
      data: [],
      live: 'Mouse presets follow the pointer in two dimensions. Try them in Play.',
    };
  const module = (getAllPresets() as Record<string, Obj>)[type];
  const factory = (module?.web ?? module?.style) as ((options: Obj) => unknown) | undefined;
  if (!factory) return { data: [], live: `“${type}” isn't a registered preset.` };
  try {
    const result = factory({
      namedEffect: named,
      duration: mode === 'scrub' ? PROGRESS_SPAN : effect.duration,
      delay: mode === 'scrub' ? 0 : effect.delay,
      easing: effect.easing,
      fill: effect.fill,
      iterations: effect.iterations,
    });
    const data = (Array.isArray(result) ? result : [])
      .filter((anim: Obj) => Array.isArray(anim.keyframes) && anim.keyframes.length)
      .map((anim: Obj) => ({
        keyframes: anim.keyframes as Keyframe[],
        label: typeof anim.name === 'string' ? anim.name.replace(/^motion-/, '') : type,
        easing: anim.easing as string | undefined,
        duration: typeof anim.duration === 'number' ? anim.duration : undefined,
        delay: typeof anim.delay === 'number' ? anim.delay : undefined,
        part: anim.part as string | undefined,
      }));
    return data.length
      ? { data }
      : { data: [], live: `${type} has no keyframes to simulate. Try it in Play.` };
  } catch {
    return { data: [], live: `${type} needs the live page to measure. Try it in Play.` };
  }
}

/** Style transitions become keyframes from each target's current value to the state value. */
function stateAnimations(effect: Obj, target: Element | undefined): AnimData[] {
  const shared = effect.transition as Obj | undefined;
  const properties = (shared?.styleProperties ?? effect.transitionProperties ?? []) as Obj[];
  const style = target ? getComputedStyle(target) : undefined;
  return properties
    .filter((p) => typeof p.name === 'string' && p.name)
    .map((p) => {
      const name = String(p.name);
      const timing = shared ?? p;
      const from = style?.getPropertyValue(name) || '';
      return {
        keyframes: [from ? { [name]: from } : {}, { [name]: String(p.value ?? '') }] as Keyframe[],
        label: name,
        easing: timing.easing as string | undefined,
        duration: Number(timing.duration ?? 0),
        delay: Number(timing.delay ?? 0),
      };
    });
}

function plan(effect: Obj, mode: TrackMode, target: Element | undefined): EffectPlan {
  if (effect.customEffect) return { data: [], live: 'Custom code runs only in the live page.' };
  if (effect.transition || effect.transitionProperties) {
    return { data: stateAnimations(effect, target), note: 'Simulated from the current value' };
  }
  if (effect.namedEffect) return presetAnimations(effect, mode);
  const keyframes = (effect.keyframeEffect as Obj | undefined)?.keyframes as Keyframe[] | undefined;
  if (keyframes?.length)
    return { data: [{ keyframes, label: String((effect.keyframeEffect as Obj).name ?? '') }] };
  return { data: [], live: 'This effect has nothing to animate yet.' };
}

/** Delays Interact's sequences add: `easing(i / last) * last * offset`, truncated like motion's. */
export function sequenceOffsets(count: number, offset: number, offsetEasing?: string): number[] {
  if (count <= 1) return [0];
  const last = count - 1;
  const ease = getJsEasing(offsetEasing) ?? ((t: number) => t);
  return Array.from({ length: count }, (_, i) => (ease(i / last) * last * offset) | 0);
}

/** Interact's default `triggerType` for timed effects and sequences, per trigger. */
const DEFAULT_TRIGGER_TYPE: Record<string, string> = {
  viewEnter: 'once',
  animationEnd: 'once',
  hover: 'alternate',
  click: 'alternate',
  activate: 'alternate',
  interest: 'alternate',
};

/**
 * What one simulated pass leaves out for a timed effect or sequence: the timeline plays forward
 * once from 0, while the live page may reverse, pause or replay it, or start it later.
 */
export function playbackNote(interaction: Interaction, triggerType: unknown): string | undefined {
  const { trigger } = interaction;
  if (trigger === 'animationEnd') {
    const id = (interaction.params as Obj | undefined)?.effectId;
    return `Starts when “${typeof id === 'string' && id ? id : '?'}” ends; 0 is that moment`;
  }
  const type = typeof triggerType === 'string' ? triggerType : DEFAULT_TRIGGER_TYPE[trigger];
  if (type === 'alternate') {
    const reverse =
      trigger === 'click' || trigger === 'activate'
        ? 'the next click plays it in reverse'
        : trigger === 'viewEnter'
          ? 'leaving view plays it in reverse'
          : 'leaving plays it in reverse';
    return `Forward pass only; ${reverse}`;
  }
  if (type === 'state') return 'One pass; the trigger pauses and resumes it live';
  if (type === 'repeat')
    return trigger === 'viewEnter'
      ? 'Replays each time it enters view'
      : 'Restarts each time the trigger fires';
  return undefined;
}

function addressOf(node: Obj, fallbackKey?: string): ElementAddress {
  return {
    key: (node.key as string | undefined) || fallbackKey,
    listContainer: node.listContainer as string | undefined,
    listItemSelector: node.listItemSelector as string | undefined,
    selector: node.selector as string | undefined,
  };
}

export class TimelineEngine {
  private _stageRoot: ShadowRoot;
  private _animations: Animation[] = [];
  private _tracks: TrackInfo[] = [];
  private _rafId: number | null = null;
  private _tickCallback: TickCallback | null = null;
  private _playing = false;
  /** Reverts the SplitText parts the timeline made, newest first. */
  private _splitCleanups: (() => void)[] = [];

  constructor(stageRoot: ShadowRoot) {
    this._stageRoot = stageRoot;
  }

  /**
   * Splits text the way the running preview would. The timeline runs on a paused scene, which
   * Interact has restored to its original markup, so `.split-*` targets match nothing until the
   * split is made again. Interact runs an interaction's `$splitText` on its source element and an
   * effect's on its target element, before resolving targets; each value runs once per element.
   */
  private _applySplits(config: InteractConfig, interactionIndex: number): void {
    this._revertSplits();
    const interaction = config.interactions[interactionIndex] as Obj | undefined;
    if (!interaction) return;
    const done = new Map<Element, Set<unknown>>();
    const run = (node: Obj, key: unknown) => {
      const value = node[SPLIT_TEXT_FIELD];
      const root = typeof key === 'string' && key ? keyElement(this._stageRoot, key) : undefined;
      if (!value || typeof value !== 'object' || !root) return;
      const applied = done.get(root) ?? new Set();
      if (applied.has(value)) return;
      applied.add(value);
      done.set(root, applied);
      try {
        const cleanup = splitTextPlugin(value, { root: root as HTMLElement });
        if (cleanup) this._splitCleanups.push(cleanup);
      } catch {
        // An invalid container selector splits nothing, as in the live page
      }
    };
    const base: ConfigPath = ['interactions', interactionIndex];
    run(interaction, interaction.key);
    (interaction.effects as unknown[] | undefined)?.forEach((_, j) => {
      const node = resolveNode(config, [...base, 'effects', j]);
      if (node && !node.missingRef) run(node.merged, node.merged.key || interaction.key);
    });
    (interaction.sequences as unknown[] | undefined)?.forEach((_, j) => {
      const seq = resolveNode(config, [...base, 'sequences', j]);
      if (!seq || seq.missingRef) return;
      const inSequence = (seq.merged.effects as Obj[] | undefined) ?? [];
      inSequence.forEach((effect) => {
        const shared =
          typeof effect.effectId === 'string'
            ? (config.effects?.[effect.effectId] as Obj | undefined)
            : undefined;
        const merged = { ...shared, ...effect };
        run(merged, merged.key || interaction.key);
      });
    });
  }

  private _revertSplits(): void {
    for (const cleanup of this._splitCleanups.splice(0).reverse()) {
      try {
        cleanup();
      } catch {
        /* the scene was remounted */
      }
    }
  }

  /** Cancels the simulated animations and restores the text SplitText changed. */
  dispose(): void {
    this.destroyAnimations();
    this._revertSplits();
  }

  /**
   * Tracks for one interaction. `itemIndex` is the list item the trigger fires on, so effects
   * paired with list items animate that item's target, as Interact does.
   */
  buildTracks(config: InteractConfig, interactionIndex: number | null, itemIndex = 0): TrackInfo[] {
    const tracks: TrackInfo[] = [];
    this._tracks = tracks;
    const interaction =
      interactionIndex == null ? undefined : config.interactions[interactionIndex];
    if (!interaction) {
      this._revertSplits();
      return tracks;
    }
    this._applySplits(config, interactionIndex!);
    const base: ConfigPath = ['interactions', interactionIndex!];
    const source = addressOf(interaction as Obj);
    const scrub = interaction.trigger === 'viewProgress' || interaction.trigger === 'pointerMove';

    interaction.effects?.forEach((_, j) => {
      const path = [...base, 'effects', j];
      const node = resolveNode(config, path);
      if (!node || node.missingRef) return;
      const effect = node.merged;
      const label = node.refId ?? `Effect ${j + 1}`;
      const skipped = this._skipReason(interaction, effect);
      const targets = skipped
        ? []
        : targetsForSource(this._stageRoot, source, addressOf(effect, interaction.key), itemIndex);
      this._addTracks(tracks, { path }, label, effect, targets, {
        mode: scrub ? 'scrub' : 'time',
        live: skipped,
        note:
          interaction.trigger === 'pointerMove'
            ? `Progress is the pointer position along ${(interaction.params as Obj | undefined)?.axis ?? 'y'}`
            : interaction.trigger === 'viewProgress'
              ? 'Progress through the effect’s scroll range'
              : effectKind(effect) === 'time'
                ? playbackNote(interaction, effect.triggerType)
                : undefined,
      });
    });

    if (SEQUENCE_TRIGGERS.has(interaction.trigger)) {
      interaction.sequences?.forEach((_, j) =>
        this._addSequence(tracks, config, interaction, base, j),
      );
    }
    return tracks;
  }

  /** Interact drops an effect that uses a different list than its list interaction. */
  private _skipReason(interaction: Interaction, effect: Obj): string | undefined {
    if (!interaction.listContainer || !effect.listContainer) return undefined;
    const sameKey = !effect.key || effect.key === interaction.key;
    if (sameKey && effect.listContainer === interaction.listContainer) return undefined;
    return 'Interact skips this effect: an effect on a list interaction must use the same list.';
  }

  private _addSequence(
    tracks: TrackInfo[],
    config: InteractConfig,
    interaction: Interaction,
    base: ConfigPath,
    j: number,
  ): void {
    const seqPath = [...base, 'sequences', j];
    const seq = resolveNode(config, seqPath);
    if (!seq || seq.missingRef) return;
    const {
      delay = 0,
      offset = 0,
      offsetEasing,
    } = seq.merged as {
      delay?: number;
      offset?: number;
      offsetEasing?: string;
    };
    const effects = (seq.merged.effects as Obj[] | undefined) ?? [];
    const ownsEffects = Array.isArray(seq.local.effects);
    const group = seq.refId ? `Seq ${seq.refId}` : `Seq ${j + 1}`;

    // Every element an effect targets is its own step, so a list target staggers per item.
    const steps: { selection: Selection; label: string; effect: Obj; target: Element }[] = [];
    const empty: { selection: Selection; label: string; effect: Obj }[] = [];
    effects.forEach((_, k) => {
      const path =
        ownsEffects || !seq.sharedPath
          ? [...seqPath, 'effects', k]
          : [...seq.sharedPath, 'effects', k];
      const node = resolveNode(config, path);
      if (!node || node.missingRef) return;
      const selection: Selection =
        ownsEffects || !seq.sharedPath ? { path } : { path, via: seqPath };
      const label = node.refId ?? `Effect ${k + 1}`;
      const targets = resolveElements(this._stageRoot, addressOf(node.merged, interaction.key));
      if (!targets.length) empty.push({ selection, label, effect: node.merged });
      targets.forEach((target, n) =>
        steps.push({
          selection,
          label: targets.length > 1 ? `${label} · ${n + 1}` : label,
          effect: node.merged,
          target,
        }),
      );
    });

    // Interact builds a sequence only when every effect finds its elements.
    if (empty.length) {
      const live = `Interact skips this sequence: ${empty.map((e) => e.label).join(', ')} ${empty.length === 1 ? 'matches' : 'match'} no element on the stage.`;
      const seen = new Set<Selection>();
      for (const step of [...steps, ...empty]) {
        if (seen.has(step.selection)) continue;
        seen.add(step.selection);
        const label = 'target' in step ? step.label.replace(/ · \d+$/, '') : step.label;
        this._addTracks(tracks, step.selection, label, step.effect, [], {
          mode: 'time',
          group,
          live,
        });
      }
      return;
    }

    const note = playbackNote(interaction, seq.merged.triggerType);
    const offsets = sequenceOffsets(steps.length, Number(offset), offsetEasing);
    steps.forEach((step, i) =>
      this._addTracks(tracks, step.selection, step.label, step.effect, [step.target], {
        mode: 'time',
        extraDelay: Number(delay) + offsets[i],
        group,
        note,
      }),
    );
  }

  private _addTracks(
    tracks: TrackInfo[],
    selection: Selection,
    label: string,
    effect: Obj,
    targets: Element[],
    options: {
      mode: TrackMode;
      extraDelay?: number;
      group?: string;
      live?: string;
      note?: string;
    },
  ): void {
    const { mode, extraDelay = 0, group } = options;
    const prefix = group ? `${group}: ` : '';
    const live = (note: string) => {
      tracks.push({
        trackId: `track-${tracks.length}`,
        selection,
        label: `${prefix}${label}`,
        note,
        targets,
        delay: 0,
        duration: 0,
        keyframes: [],
        easing: 'linear',
        iterations: 1,
        direction: 'normal',
        fill: 'none',
        mode: 'live',
        group,
      });
    };

    if (options.live) return live(options.live);
    if (!targets.length) return live('No element on the stage matches this target.');
    const { data, note, live: liveReason } = plan(effect, mode, targets[0]);
    if (liveReason) return live(liveReason);

    const kind = effectKind(effect);
    const rawIterations = Number(effect.iterations ?? 1);
    const infinite = !Number.isFinite(rawIterations) || rawIterations <= 0;
    const iterations =
      mode === 'scrub' ? 1 : infinite ? INFINITE_PREVIEW_ITERATIONS : rawIterations;
    const direction: PlaybackDirection = effect.alternate
      ? effect.reversed
        ? 'alternate-reverse'
        : 'alternate'
      : effect.reversed
        ? 'reverse'
        : 'normal';
    const notes = [
      options.note,
      note,
      infinite && mode !== 'scrub' ? `Repeats forever; showing ${iterations} iterations` : '',
      targets.length > 1 ? `${targets.length} elements` : '',
    ].filter(Boolean);

    for (const anim of data) {
      const ownTiming = kind === 'state';
      tracks.push({
        trackId: `track-${tracks.length}`,
        selection,
        label: `${prefix}${label}${data.length > 1 && anim.label ? ` · ${anim.label}` : ''}`,
        note: notes.join(' · ') || undefined,
        targets,
        delay:
          mode === 'scrub'
            ? 0
            : extraDelay +
              (ownTiming ? (anim.delay ?? 0) : (anim.delay ?? Number(effect.delay ?? 0))),
        duration:
          mode === 'scrub'
            ? PROGRESS_SPAN
            : ownTiming
              ? (anim.duration ?? 0)
              : (anim.duration ?? Number(effect.duration ?? 0)),
        keyframes: anim.keyframes,
        easing: resolveCssEasing(ownTiming ? anim.easing : (effect.easing ?? anim.easing)),
        iterations,
        direction,
        fill: (effect.fill as FillMode | undefined) ?? 'both',
        composite: effect.composite as CompositeOperation | undefined,
        mode,
        part: anim.part,
        group,
      });
    }
  }

  createAnimations(tracks: TrackInfo[]): void {
    this.destroyAnimations();
    this._tracks = tracks;

    for (const track of tracks) {
      if (track.mode === 'live' || track.keyframes.length === 0) continue;
      for (const target of track.targets) {
        const element = track.part
          ? target.matches(`[data-motion-part~="${track.part}"]`)
            ? target
            : target.querySelector(`[data-motion-part~="${track.part}"]`)
          : target;
        if (!element) continue;
        try {
          const anim = element.animate(track.keyframes, {
            duration: Math.max(track.duration, 0),
            delay: track.delay,
            easing: track.easing,
            iterations: track.iterations,
            direction: track.direction,
            fill: track.fill,
            composite: track.composite,
          });
          anim.pause();
          anim.currentTime = 0;
          this._animations.push(anim);
        } catch {
          // Skip keyframes the browser rejects
        }
      }
    }
  }

  destroyAnimations(): void {
    this._stopLoop();
    for (const anim of this._animations) {
      try {
        anim.cancel();
      } catch {
        /* already cancelled */
      }
    }
    this._animations = [];
    this._playing = false;
  }

  /** Whether the tracks run over scroll or pointer progress rather than time. */
  get isProgress(): boolean {
    const simulated = this._tracks.filter((t) => t.mode !== 'live');
    return simulated.length > 0 && simulated.every((t) => t.mode === 'scrub');
  }

  play(): void {
    if (this._animations.length === 0) return;
    if (this.currentTime >= this.totalDuration) this.seekTo(0);
    this._playing = true;
    for (const anim of this._animations) anim.play();
    this._startLoop();
  }

  pause(): void {
    this._playing = false;
    this._stopLoop();
    for (const anim of this._animations) anim.pause();
  }

  stop(): void {
    this._playing = false;
    this._stopLoop();
    for (const anim of this._animations) anim.pause();
    this.seekTo(0);
  }

  seekTo(timeMs: number): void {
    const clamped = Math.max(0, Math.min(timeMs, this.totalDuration));
    for (const anim of this._animations) anim.currentTime = clamped;
    this._tickCallback?.(clamped);
  }

  get currentTime(): number {
    let max = 0;
    for (const anim of this._animations) {
      const ct = typeof anim.currentTime === 'number' ? anim.currentTime : 0;
      if (ct > max) max = ct;
    }
    return max;
  }

  get totalDuration(): number {
    const simulated = this._tracks.filter((t) => t.mode !== 'live');
    if (simulated.length === 0) return 0;
    return Math.max(...simulated.map((t) => t.delay + t.duration * t.iterations));
  }

  get isPlaying(): boolean {
    return this._playing;
  }

  onTick(callback: TickCallback): void {
    this._tickCallback = callback;
  }

  private _startLoop(): void {
    this._stopLoop();
    const tick = () => {
      if (!this._playing) return;
      const time = Math.min(this.currentTime, this.totalDuration);
      this._tickCallback?.(time);
      const allFinished = this._animations.every((a) => a.playState === 'finished');
      if (allFinished || time >= this.totalDuration) {
        this._playing = false;
        this.pause();
        this._tickCallback?.(this.totalDuration);
        return;
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  private _stopLoop(): void {
    if (this._rafId != null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }
}
