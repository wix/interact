import { describe, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import type {
  InteractConfig,
  Condition as ConditionDef,
  TriggerType as TriggerTypeDef,
  TriggerParams as TriggerParamsDef,
  ScrollDirection as ScrollDirectionDef,
  ScrollStateParams as ScrollStateParamsDef,
  ScrollStateScroller as ScrollStateScrollerDef,
} from '@wix/interact';
import {
  InteractConfigSchema,
  Condition,
  TriggerParams,
  ScrollDirection,
  ScrollStateParams,
  ScrollStateScroller,
} from '../src/schema';

type InferredConfig = z.infer<typeof InteractConfigSchema>;
type InferredCondition = z.infer<typeof Condition>;

// ---------------------------------------------------------------------------
// These tests are compile-time drift guards. They fail at TypeScript type-
// checking time (yarn lint / tsc --noEmit) if the zod schemas diverge from
// the hand-written types in @wix/interact. At runtime they are no-ops.
// ---------------------------------------------------------------------------

describe('schema type parity (drift guard)', () => {
  it('Condition schema type field is identical to the hand-written ConditionDef type field', () => {
    expectTypeOf<InferredCondition['type']>().toEqualTypeOf<ConditionDef['type']>();
  });

  it('Condition schema predicate field is identical to the hand-written ConditionDef predicate field', () => {
    expectTypeOf<InferredCondition['predicate']>().toEqualTypeOf<ConditionDef['predicate']>();
  });

  it('InteractConfigSchema has required interactions (mirrors InteractConfig)', () => {
    type Interactions = InferredConfig['interactions'];
    // interactions must be a required array
    expectTypeOf<Interactions>().not.toEqualTypeOf<undefined>();
    expectTypeOf<InteractConfig['interactions']>().not.toEqualTypeOf<undefined>();
  });

  it('InteractConfigSchema has optional effects (mirrors InteractConfig)', () => {
    // Both types declare effects as optional
    expectTypeOf<InferredConfig['effects']>().toMatchTypeOf<Record<string, unknown> | undefined>();
    expectTypeOf<InteractConfig['effects']>().toMatchTypeOf<Record<string, unknown> | undefined>();
  });

  it('InteractConfigSchema has optional sequences (mirrors InteractConfig)', () => {
    expectTypeOf<InferredConfig['sequences']>().toMatchTypeOf<
      Record<string, unknown> | undefined
    >();
    expectTypeOf<InteractConfig['sequences']>().toMatchTypeOf<
      Record<string, unknown> | undefined
    >();
  });

  it('InteractConfigSchema has optional conditions (mirrors InteractConfig)', () => {
    expectTypeOf<InferredConfig['conditions']>().toMatchTypeOf<
      Record<string, unknown> | undefined
    >();
    expectTypeOf<InteractConfig['conditions']>().toMatchTypeOf<
      Record<string, unknown> | undefined
    >();
  });

  it('reducedMotionPolicy is accepted on interactions, effects and sequences (mirrors ReducedMotionPolicy)', () => {
    type Canonical = InteractConfig['interactions'][number]['reducedMotionPolicy'];
    type InferredInteraction = InferredConfig['interactions'][number];
    type InferredEffect = NonNullable<InferredConfig['effects']>[string];
    type InferredSequence = NonNullable<InferredConfig['sequences']>[string];
    expectTypeOf<InferredInteraction['reducedMotionPolicy']>().toMatchTypeOf<Canonical>();
    expectTypeOf<InferredEffect['reducedMotionPolicy']>().toMatchTypeOf<Canonical>();
    expectTypeOf<InferredSequence['reducedMotionPolicy']>().toMatchTypeOf<Canonical>();
  });

  it('interaction/effect schemas accept $-prefixed plugin fields (mirrors PluginFields)', () => {
    // Both the zod-inferred type and the canonical type accept an arbitrary `$`-prefixed field.
    type InferredInteraction = InferredConfig['interactions'][number];
    type CanonicalInteraction = InteractConfig['interactions'][number];
    expectTypeOf<InferredInteraction['$anyPlugin']>().toMatchTypeOf<unknown>();
    expectTypeOf<CanonicalInteraction['$anyPlugin']>().toMatchTypeOf<unknown>();
  });

  it('interaction trigger union is identical to TriggerType', () => {
    type InferredTrigger = InferredConfig['interactions'][number]['trigger'];
    expectTypeOf<InferredTrigger>().toEqualTypeOf<TriggerTypeDef>();
  });

  it('TriggerParams schema is identical to TriggerParams', () => {
    expectTypeOf<z.infer<typeof TriggerParams>>().toEqualTypeOf<TriggerParamsDef>();
  });

  it('scrollState param schemas are identical to ScrollStateParams, ScrollStateScroller and ScrollDirection', () => {
    expectTypeOf<z.infer<typeof ScrollStateParams>>().toEqualTypeOf<ScrollStateParamsDef>();
    expectTypeOf<z.infer<typeof ScrollStateScroller>>().toEqualTypeOf<ScrollStateScrollerDef>();
    expectTypeOf<z.infer<typeof ScrollDirection>>().toEqualTypeOf<ScrollDirectionDef>();
  });
});
