import type { InteractConfig } from '@wix/interact';
import { Interact } from '@wix/interact';
import { validateInteractConfig, type ValidationError } from '@wix/interact-validate';
import { validateSplitTextPluginConfig } from '@wix/interact-validate/splittext';
import * as presets from '@wix/motion-presets';
import { isObj, pathLabel, type ConfigPath } from './paths';

export type ParseResult =
  | { ok: true; config: InteractConfig; warnings: ValidationError[] }
  | { ok: false; errors: string[] };

let presetsRegistered = false;

/**
 * Registers the presets on Interact, so the validator checks `namedEffect` parameters against
 * their schemas: it only checks presets registered in the same process. The preview registers
 * the same table; registering twice is harmless.
 */
export function ensurePresetsRegistered(): void {
  if (presetsRegistered) return;
  Interact.registerEffects(presets as unknown as Parameters<typeof Interact.registerEffects>[0]);
  presetsRegistered = true;
}

function describe(path: ConfigPath, message: string): string {
  return path.length ? `${pathLabel(path)}: ${message}` : message;
}

/** Every `$splitText` the config carries, by location, checked against the plugin's schema. */
function splitTextErrors(value: unknown): string[] {
  const errors: string[] = [];
  const interactions = isObj(value) && Array.isArray(value.interactions) ? value.interactions : [];
  interactions.forEach((interaction, i) => {
    if (!isObj(interaction) || interaction.$splitText === undefined) return;
    const result = validateSplitTextPluginConfig(interaction.$splitText);
    if (result.ok) return;
    for (const error of result.errors)
      errors.push(describe(['interactions', i, '$splitText', ...error.path], error.message));
  });
  return errors;
}

/** Checks a config value as the preview would run it. */
export function checkConfig(value: unknown): ParseResult {
  ensurePresetsRegistered();
  const result = validateInteractConfig(value);
  const errors = result.errors
    .filter((e) => e.severity === 'error')
    .map((e) => describe(e.path, e.message));
  errors.push(...splitTextErrors(value));
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    config: value as InteractConfig,
    warnings: result.errors.filter((e) => e.severity !== 'error'),
  };
}

/**
 * Reads config JSON typed or pasted by the learner. Only a config that parses and validates
 * without errors reaches the preview; anything else is reported and the draft stays as it was.
 * `effects` may be left out.
 */
export function parseConfigText(text: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`Not valid JSON: ${(error as Error).message}`] };
  }
  return checkConfig(value);
}
