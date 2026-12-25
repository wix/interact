import type { InteractConfig } from '@wix/interact';
import { validateInteractConfig, type ValidationError } from '@wix/interact-validate';
import { pathLabel } from './paths';

export type ParseResult =
  | { ok: true; config: InteractConfig; warnings: ValidationError[] }
  | { ok: false; errors: string[] };

function describe(error: ValidationError): string {
  return error.path.length ? `${pathLabel(error.path)}: ${error.message}` : error.message;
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
  const result = validateInteractConfig(value);
  const errors = result.errors.filter((e) => e.severity === 'error');
  if (errors.length) return { ok: false, errors: errors.map(describe) };
  return {
    ok: true,
    config: value as InteractConfig,
    warnings: result.errors.filter((e) => e.severity !== 'error'),
  };
}
