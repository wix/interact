import type { InteractConfig } from '@wix/interact';
import { cssEasings } from '@wix/motion';
import { getAllPresets } from '../interact/preset-registry';
import { resolveNode, type Obj, type Selection } from '../model/entities';
import type { ConfigPath } from '../model/paths';

const cssEasingMap = cssEasings as Record<string, string>;

function resolveCssEasing(easing: string | undefined): string {
  if (!easing) return 'ease';
  if (cssEasingMap[easing]) return cssEasingMap[easing];
  if (
    easing === 'linear' ||
    easing.startsWith('cubic-bezier') ||
    easing.startsWith('ease') ||
    easing.startsWith('steps')
  ) {
    return easing;
  }
  return 'ease';
}

export interface TrackInfo {
  trackId: string;
  effectId: string;
  /** Where the effect lives in the config, for selecting it from the timeline. */
  selection: Selection;
  label: string;
  targetElement: Element | null;
  delay: number;
  duration: number;
  keyframes: Keyframe[];
  easing: string;
  iterations: number;
  fill: FillMode;
  isScrub: boolean;
  type: 'time' | 'scrub' | 'transition';
  group?: string;
}

type TickCallback = (timeMs: number) => void;

const SCRUB_DEFAULT_DURATION = 1000;

interface ResolvedAnimData {
  keyframes: Keyframe[];
  label: string;
  easing?: string;
  duration?: number;
  delay?: number;
}

function resolveNamedEffect(effect: Record<string, any>): ResolvedAnimData[] {
  const named = effect.namedEffect;
  if (!named?.type) return [{ keyframes: [{ opacity: 0 }, { opacity: 1 }], label: 'unknown' }];

  const presets = getAllPresets() as Record<string, any>;
  const presetModule = presets[named.type];
  if (!presetModule?.web && !presetModule?.style) {
    return [{ keyframes: [{ opacity: 0 }, { opacity: 1 }], label: named.type }];
  }

  try {
    const options: Record<string, any> = {
      namedEffect: named,
      duration: effect.duration ?? SCRUB_DEFAULT_DURATION,
      delay: effect.delay ?? 0,
      easing: effect.easing,
      fill: effect.fill,
      iterations: effect.iterations,
    };

    const factory = presetModule.web ?? presetModule.style;
    const animDataArray: any[] = factory(options);

    if (!Array.isArray(animDataArray) || animDataArray.length === 0) {
      return [{ keyframes: [{ opacity: 0 }, { opacity: 1 }], label: named.type }];
    }

    const resolved = animDataArray
      .filter((animData: any) => animData.keyframes?.length > 0)
      .map((animData: any) => ({
        keyframes: (animData.keyframes ?? []) as Keyframe[],
        label: animData.name ?? named.type,
        easing: resolveCssEasing(animData.easing),
        duration: typeof animData.duration === 'number' ? animData.duration : undefined,
        delay: typeof animData.delay === 'number' ? animData.delay : undefined,
      }));

    return resolved.length > 0
      ? resolved
      : [{ keyframes: [{ opacity: 0 }, { opacity: 1 }], label: named.type }];
  } catch {
    return [{ keyframes: [{ opacity: 0 }, { opacity: 1 }], label: named.type }];
  }
}

function resolveKeyframes(effect: Record<string, any>): Keyframe[] {
  if (effect.keyframeEffect?.keyframes?.length) {
    return effect.keyframeEffect.keyframes;
  }
  if (effect.transitionProperties?.length) {
    const from: Record<string, string> = {};
    const to: Record<string, string> = {};
    for (const prop of effect.transitionProperties) {
      from[prop.name] = 'initial';
      to[prop.name] = prop.value;
    }
    return [from, to];
  }
  return [{ opacity: 0 }, { opacity: 1 }];
}

function resolveLabel(effect: Record<string, any>, effectId: string): string {
  if (effect.keyframeEffect?.name) return effect.keyframeEffect.name;
  if (effect.namedEffect?.type) return effect.namedEffect.type;
  if (effect.transitionProperties?.length) {
    return effect.transitionProperties.map((p: any) => p.name).join(', ');
  }
  return effectId;
}

function detectEffectType(effect: Record<string, any>): 'time' | 'scrub' | 'transition' {
  if ('transitionProperties' in effect || 'transition' in effect) return 'transition';
  if ('duration' in effect) return 'time';
  return 'scrub';
}

export class TimelineEngine {
  private _stageRoot: ShadowRoot;
  private _animations: Animation[] = [];
  private _tracks: TrackInfo[] = [];
  private _rafId: number | null = null;
  private _tickCallback: TickCallback | null = null;
  private _playing = false;

  constructor(stageRoot: ShadowRoot) {
    this._stageRoot = stageRoot;
  }

  buildTracks(config: InteractConfig, interactionIndex: number | null): TrackInfo[] {
    const tracks: TrackInfo[] = [];
    const interaction =
      interactionIndex == null ? undefined : config.interactions[interactionIndex];
    this._tracks = tracks;
    if (!interaction) return tracks;

    const add = (path: ConfigPath, extraDelay: number, group?: string, via?: ConfigPath) => {
      const node = resolveNode(config, path);
      if (!node || node.missingRef) return;
      const selection: Selection = via ? { path, via } : { path };
      const target = this._target(node.merged, interaction.key);
      const label = node.refId ?? `Effect ${(path[path.length - 1] as number) + 1}`;
      tracks.push(
        ...this._buildEffectTracks(
          label,
          selection,
          node.merged,
          target,
          extraDelay,
          tracks.length,
          group,
        ),
      );
    };

    const base: ConfigPath = ['interactions', interactionIndex!];
    interaction.effects?.forEach((_, j) => add([...base, 'effects', j], 0));

    interaction.sequences?.forEach((_, j) => {
      const seqPath = [...base, 'sequences', j];
      const seq = resolveNode(config, seqPath);
      if (!seq || seq.missingRef) return;
      const { delay = 0, offset = 0 } = seq.merged as { delay?: number; offset?: number };
      const effects = (seq.merged.effects as Obj[] | undefined) ?? [];
      const ownsEffects = Array.isArray(seq.local.effects);
      const group = seq.refId ? `Seq ${seq.refId}` : `Seq ${j + 1}`;
      effects.forEach((_, k) => {
        const stagger = Number(delay) + k * Number(offset);
        if (ownsEffects || !seq.sharedPath) add([...seqPath, 'effects', k], stagger, group);
        else add([...seq.sharedPath, 'effects', k], stagger, group, seqPath);
      });
    });

    return tracks;
  }

  private _target(effect: Obj, interactionKey: string): Element | null {
    const key = (effect.key as string | undefined) || interactionKey;
    if (!key) return null;
    const wrapper = this._stageRoot.querySelector(
      `interact-element[data-interact-key="${CSS.escape(key)}"]`,
    );
    if (!wrapper) return null;
    const selector = effect.selector as string | undefined;
    if (selector) {
      try {
        return wrapper.querySelector(selector);
      } catch {
        return null;
      }
    }
    return wrapper.firstElementChild ?? wrapper;
  }

  private _buildEffectTracks(
    effectId: string,
    selection: Selection,
    effect: Record<string, any>,
    targetElement: Element | null,
    extraDelay: number,
    startIndex: number,
    group?: string,
  ): TrackInfo[] {
    const tracks: TrackInfo[] = [];
    const type = detectEffectType(effect);
    const isScrub = type === 'scrub';
    const baseDuration = isScrub
      ? SCRUB_DEFAULT_DURATION
      : (effect.duration ??
        (type === 'transition' ? (effect.transitionProperties?.[0]?.duration ?? 300) : 300));

    if (effect.namedEffect) {
      const animTracks = resolveNamedEffect(effect);
      for (const animTrack of animTracks) {
        tracks.push({
          trackId: `track-${startIndex + tracks.length}`,
          effectId,
          selection,
          label: group ? `${group}: ${animTrack.label}` : animTrack.label,
          targetElement,
          delay: extraDelay + (animTrack.delay ?? effect.delay ?? 0),
          duration: animTrack.duration ?? baseDuration,
          keyframes: animTrack.keyframes,
          easing: resolveCssEasing(animTrack.easing ?? effect.easing),
          iterations: effect.iterations ?? 1,
          fill: (effect.fill as FillMode) ?? 'both',
          isScrub,
          type,
          group,
        });
      }
    } else {
      tracks.push({
        trackId: `track-${startIndex + tracks.length}`,
        effectId,
        selection,
        label: group
          ? `${group}: ${resolveLabel(effect, effectId)}`
          : resolveLabel(effect, effectId),
        targetElement,
        delay: extraDelay + (effect.delay ?? 0),
        duration: baseDuration,
        keyframes: resolveKeyframes(effect),
        easing: resolveCssEasing(effect.easing),
        iterations: effect.iterations ?? 1,
        fill: (effect.fill as FillMode) ?? 'both',
        isScrub,
        type,
        group,
      });
    }

    return tracks;
  }

  createAnimations(tracks: TrackInfo[]): void {
    this.destroyAnimations();
    this._tracks = tracks;

    for (const track of tracks) {
      if (!track.targetElement || track.keyframes.length === 0) continue;

      try {
        const anim = track.targetElement.animate(track.keyframes, {
          duration: track.duration,
          delay: track.delay,
          easing: track.easing,
          iterations: track.iterations,
          fill: track.fill,
          direction: 'normal',
        });
        anim.pause();
        this._animations.push(anim);
      } catch {
        // Skip invalid keyframes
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

  play(): void {
    if (this._animations.length === 0) return;
    this._playing = true;

    for (const anim of this._animations) {
      anim.play();
    }

    this._startLoop();
  }

  pause(): void {
    this._playing = false;
    this._stopLoop();
    for (const anim of this._animations) {
      anim.pause();
    }
  }

  stop(): void {
    this._playing = false;
    this._stopLoop();
    this.seekTo(0);
    for (const anim of this._animations) {
      anim.pause();
    }
    this._tickCallback?.(0);
  }

  seekTo(timeMs: number): void {
    const clamped = Math.max(0, Math.min(timeMs, this.totalDuration));
    for (const anim of this._animations) {
      anim.currentTime = clamped;
    }
    this._tickCallback?.(clamped);
  }

  get currentTime(): number {
    if (this._animations.length === 0) return 0;
    let max = 0;
    for (const anim of this._animations) {
      const ct = typeof anim.currentTime === 'number' ? anim.currentTime : 0;
      if (ct > max) max = ct;
    }
    return max;
  }

  get totalDuration(): number {
    if (this._tracks.length === 0) return 0;
    return Math.max(...this._tracks.map((t) => t.delay + t.duration * t.iterations));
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

      const time = this.currentTime;
      this._tickCallback?.(time);

      const allFinished = this._animations.every((a) => a.playState === 'finished');
      if (allFinished || time >= this.totalDuration) {
        this._playing = false;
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
