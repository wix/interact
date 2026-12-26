import type { InteractConfig } from '@wix/interact';
import { Interact } from '@wix/interact';
import { validateInteractConfig, type ValidationError } from '@wix/interact-validate';
import { validateSplitTextPluginConfig } from '@wix/interact-validate/splittext';
import * as presets from '@wix/motion-presets';
import { isObj, pathLabel, type ConfigPath } from './paths';

/** One reason a config was refused, with where in the config it is when the validator knows. */
export interface ConfigIssue {
  /** The message with its location, as the panels list it. */
  text: string;
  /** Empty for text that is not JSON, or a problem with the whole config. */
  path: ConfigPath;
}

export type ParseResult =
  | { ok: true; config: InteractConfig; warnings: ValidationError[] }
  | { ok: false; errors: string[]; issues: ConfigIssue[] };

let presetsRegistered = false;

/**
 * Registers the presets on Interact, so the validator checks `namedEffect` parameters against
 * their schemas: it only checks presets registered in the same process. The preview runs on
 * this same registration (`@wix/interact/web` exports the same `Interact`).
 */
export function ensurePresetsRegistered(): void {
  if (presetsRegistered) return;
  Interact.registerEffects(presets as unknown as Parameters<typeof Interact.registerEffects>[0]);
  presetsRegistered = true;
}

function issue(path: ConfigPath, message: string): ConfigIssue {
  return { text: path.length ? `${pathLabel(path)}: ${message}` : message, path };
}

function refused(issues: ConfigIssue[]): ParseResult {
  return { ok: false, errors: issues.map((i) => i.text), issues };
}

/** Every `$splitText` the config carries, by location, checked against the plugin's schema. */
function splitTextIssues(value: unknown): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  const interactions = isObj(value) && Array.isArray(value.interactions) ? value.interactions : [];
  interactions.forEach((interaction, i) => {
    if (!isObj(interaction) || interaction.$splitText === undefined) return;
    const result = validateSplitTextPluginConfig(interaction.$splitText);
    if (result.ok) return;
    for (const error of result.errors)
      issues.push(issue(['interactions', i, '$splitText', ...error.path], error.message));
  });
  return issues;
}

/** Checks a config value as the preview would run it. */
export function checkConfig(value: unknown): ParseResult {
  ensurePresetsRegistered();
  const result = validateInteractConfig(value);
  const issues = result.errors
    .filter((e) => e.severity === 'error')
    .map((e) => issue(e.path, e.message));
  issues.push(...splitTextIssues(value));
  if (issues.length) return refused(issues);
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
    return refused([issue([], `Not valid JSON: ${(error as Error).message}`)]);
  }
  return checkConfig(value);
}
