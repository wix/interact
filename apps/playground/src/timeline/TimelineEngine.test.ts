// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { InteractConfig, Interaction } from '@wix/interact';
import { getComponent } from '@wix/interact-scenes';
import { createComponentDraft } from '../store/reducer';
import { retargetSplitParts } from '../model/splitText';
import { playbackNote, sequenceOffsets, TimelineEngine } from './TimelineEngine';

describe('sequenceOffsets', () => {
  it('staggers steps linearly by default', () => {
    expect(sequenceOffsets(4, 100)).toEqual([0, 100, 200, 300]);
  });

  it('starts a single step immediately', () => {
    expect(sequenceOffsets(1, 100)).toEqual([0]);
  });

  it('distributes offsets with the offset easing', () => {
    const offsets = sequenceOffsets(5, 100, 'quadIn');
    expect(offsets[0]).toBe(0);
    expect(offsets[4]).toBe(400);
    expect(offsets[1]).toBeLessThan(100);
  });
});

/** A stage shadow root holding the example's scene, as `pg-stage` mounts it. */
function stageFor(id: string): ShadowRoot {
  const host = document.body.appendChild(document.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<div class="stage-content">${getComponent(id)!.html}</div>`;
  return root;
}

afterEach(() => document.body.replaceChildren());

describe('TimelineEngine with SplitText', () => {
  const heroTitle = 'Objects shaped by water';

  it('splits the paused hero like the preview, so the word sequence has one track per word', () => {
    const root = stageFor('hero-section');
    const config = createComponentDraft('hero-section').config as InteractConfig;
    const engine = new TimelineEngine(root);
    const tracks = engine.buildTracks(config, 0);
    expect(tracks.map((t) => t.mode)).toEqual(['time', 'time', 'time', 'time']);
    expect(tracks.map((t) => t.targets[0].textContent!.trim())).toEqual([
      'Objects',
      'shaped',
      'by',
      'water',
    ]);
    expect(tracks.map((t) => t.delay)).toEqual([0, 90, 180, 270]);
    // viewEnter plays once by default, so one pass is the whole story.
    expect(tracks[0].note).toBeUndefined();
    engine.dispose();
    expect(root.querySelector('.split-w, .split-c')).toBeNull();
    expect(root.querySelector('.hero-title')!.textContent).toBe(heroTitle);
  });

  it('re-splits on rebuild without nesting, e.g. after switching words to characters', () => {
    const root = stageFor('hero-section');
    const config = createComponentDraft('hero-section').config as InteractConfig;
    const engine = new TimelineEngine(root);
    engine.buildTracks(config, 0);

    const interaction = config.interactions[0] as Interaction & { $splitText: object };
    const chars: InteractConfig = {
      ...config,
      interactions: [
        {
          ...interaction,
          $splitText: { ...interaction.$splitText, type: 'chars' },
          ...retargetSplitParts(interaction, 'words', 'chars'),
        } as Interaction,
      ],
    };
    const tracks = engine.buildTracks(chars, 0);
    expect(root.querySelectorAll('.split-w')).toHaveLength(0);
    // One step per character part, in reading order (SplitText wraps spaces too).
    expect(tracks).toHaveLength(root.querySelectorAll('.split-c').length);
    expect(tracks.map((t) => t.targets[0].textContent).join('')).toBe(heroTitle);
    expect(tracks.every((t) => t.targets[0].classList.contains('split-c'))).toBe(true);
    engine.dispose();
    expect(root.querySelector('.hero-title')!.textContent).toBe(heroTitle);
  });

  it('reverts the split when no interaction is selected', () => {
    const root = stageFor('hero-section');
    const config = createComponentDraft('hero-section').config as InteractConfig;
    const engine = new TimelineEngine(root);
    engine.buildTracks(config, 0);
    expect(engine.buildTracks(config, null)).toEqual([]);
    expect(root.querySelector('.split-w')).toBeNull();
  });
});

describe('TimelineEngine sequences', () => {
  it('marks every effect of a sequence live-only when one matches nothing, as Interact skips it', () => {
    const root = stageFor('header');
    const config = createComponentDraft('header').config as InteractConfig;
    const sequence = config.interactions[0].sequences![0] as { effects: object[] };
    const broken = {
      ...config,
      interactions: [
        {
          ...config.interactions[0],
          sequences: [
            { ...sequence, effects: [...sequence.effects, { key: 'header', selector: '.nope' }] },
          ],
        },
      ],
    } as InteractConfig;
    const tracks = new TimelineEngine(root).buildTracks(broken, 0);
    expect(tracks.length).toBe(sequence.effects.length + 1);
    expect(tracks.every((t) => t.mode === 'live')).toBe(true);
    expect(tracks[0].note).toMatch(/Interact skips this sequence: Effect 3 matches no element/);
  });

  it('staggers the header panel and each of its links', () => {
    const root = stageFor('header');
    const config = createComponentDraft('header').config as InteractConfig;
    const tracks = new TimelineEngine(root).buildTracks(config, 0);
    expect(tracks.length).toBeGreaterThan(2);
    expect(tracks.every((t) => t.mode === 'time')).toBe(true);
    expect(tracks[0].note).toContain('the next click plays it in reverse');
  });
});

describe('playbackNote', () => {
  const at = (trigger: string, params?: object) => ({ key: 'a', trigger, params }) as Interaction;

  it('says what a single forward pass leaves out', () => {
    expect(playbackNote(at('hover'), undefined)).toBe(
      'Forward pass only; leaving plays it in reverse',
    );
    expect(playbackNote(at('viewEnter'), 'repeat')).toBe('Replays each time it enters view');
    expect(playbackNote(at('click'), 'state')).toMatch(/pauses and resumes/);
    expect(playbackNote(at('animationEnd', { effectId: 'intro' }), undefined)).toMatch(
      /Starts when “intro” ends/,
    );
  });

  it('adds nothing for a one-off pass', () => {
    expect(playbackNote(at('viewEnter'), undefined)).toBeUndefined();
    expect(playbackNote(at('click'), 'once')).toBeUndefined();
  });
});
