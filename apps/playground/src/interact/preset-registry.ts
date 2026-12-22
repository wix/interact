import * as presets from '@wix/motion-presets';
import { Interact } from '@wix/interact';
import type { EffectKind } from '../model/entities';

export type PresetCategory = 'Entrance' | 'Ongoing' | 'Scroll' | 'Mouse' | 'Background scroll';

export interface PresetParam {
  name: string;
  type: 'enum' | 'number' | 'bool' | 'length' | 'lengthObject' | 'angle' | string;
  values?: readonly unknown[];
  min?: number;
  max?: number;
  int?: boolean;
  default?: unknown;
}

export interface PresetEntry {
  name: string;
  category: PresetCategory;
  params: PresetParam[];
  /** Needs code supplied by the app (e.g. a `customEffect` function); not configurable as JSON. */
  requiresCode?: boolean;
  experimental?: boolean;
}

const CATEGORY_ORDER: PresetCategory[] = [
  'Entrance',
  'Ongoing',
  'Scroll',
  'Background scroll',
  'Mouse',
];

function categoryOf(name: string): PresetCategory {
  if (/^Bg|^ImageParallax$/.test(name)) return 'Background scroll';
  if (name.endsWith('Mouse')) return 'Mouse';
  if (name.endsWith('Scroll')) return 'Scroll';
  if (name.endsWith('In')) return 'Entrance';
  return 'Ongoing';
}

type PresetModule = { schema?: Record<string, Omit<PresetParam, 'name'>> };

export const presetCatalog: PresetEntry[] = Object.entries(
  presets as unknown as Record<string, PresetModule>,
)
  .filter(([, module]) => module && (typeof module === 'object' || typeof module === 'function'))
  .map(([name, module]) => {
    const category = categoryOf(name);
    return {
      name,
      category,
      params: Object.entries(module.schema ?? {}).map(([param, def]) => ({ name: param, ...def })),
      requiresCode: name === 'CustomMouse' || undefined,
      experimental: category === 'Background scroll' || undefined,
    };
  })
  .sort(
    (a, b) =>
      CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
      a.name.localeCompare(b.name),
  );

export function getPreset(name: string | undefined): PresetEntry | undefined {
  return presetCatalog.find((preset) => preset.name === name);
}

/** Categories that work for an effect kind, narrowed by the trigger when it is known. */
export function compatibleCategories(kind: EffectKind | null, trigger?: string): PresetCategory[] {
  if (kind === 'time') return ['Entrance', 'Ongoing'];
  if (kind === 'scrub') {
    if (trigger === 'pointerMove') return ['Mouse'];
    if (trigger === 'viewProgress') return ['Scroll', 'Background scroll'];
    return ['Scroll', 'Background scroll', 'Mouse'];
  }
  return [];
}

export function incompatibilityReason(
  preset: PresetEntry,
  allowed: PresetCategory[],
): string | undefined {
  if (preset.requiresCode) return 'needs a customEffect function in code';
  if (allowed.includes(preset.category)) return undefined;
  if (preset.category === 'Mouse') return 'needs a pointerMove trigger';
  if (preset.category === 'Scroll' || preset.category === 'Background scroll')
    return 'needs a viewProgress trigger';
  return 'needs a time-based trigger';
}

export function getAllPresets(): Record<string, unknown> {
  return presets as unknown as Record<string, unknown>;
}

let registered = false;

/** Registers presets on Interact, for the runtime and for named-effect parameter validation. */
export function ensurePresetsRegistered(): void {
  if (registered) return;
  Interact.registerEffects(getAllPresets() as Parameters<typeof Interact.registerEffects>[0]);
  registered = true;
}
