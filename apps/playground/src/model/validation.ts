import { validateInteractConfig, RangeOffset, TimeEffect } from '@wix/interact-validate';
import { validateSplitTextPluginConfig } from '@wix/interact-validate/splittext';
import type { InteractConfig } from '@wix/interact';
import { ensurePresetsRegistered, getPreset } from '../interact/preset-registry';
import {
  EFFECT_KIND_LABELS,
  effectKind,
  forEachNode,
  nodeKind,
  resolveNode,
  SOURCE_KEYS,
  STATE_KEYS,
  triggerDef,
  type Obj,
} from './entities';
import { getAt, pathKey, startsWith, type ConfigPath } from './paths';

export type IssueSeverity = 'error' | 'warning' | 'info';

export interface Issue {
  path: ConfigPath;
  message: string;
  severity: IssueSeverity;
  code: string;
  hint?: string;
}

export const PLUGIN_PREFIX = '$';
export const SPLIT_TEXT_FIELD = '$splitText';

const SEVERITY_ORDER: Record<IssueSeverity, number> = { error: 0, warning: 1, info: 2 };

export function hasErrors(issues: readonly Issue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}

/** Issues at a path or anywhere below it. */
export function issuesWithin(issues: readonly Issue[], path: ConfigPath): Issue[] {
  return issues.filter((issue) => startsWith(issue.path, path));
}

export function pluginFields(node: Obj | undefined): string[] {
  return node ? Object.keys(node).filter((key) => key.startsWith(PLUGIN_PREFIX)) : [];
}

type ZodLikeIssue = { path: PropertyKey[]; message: string };

function zodPath(path: PropertyKey[]): ConfigPath {
  return path.filter((p): p is string | number => typeof p === 'string' || typeof p === 'number');
}

function ownerTrigger(config: InteractConfig, path: ConfigPath): string | undefined {
  if (path[0] !== 'interactions') return undefined;
  return config.interactions[path[1] as number]?.trigger;
}

/** Explains an effect that matched none of the effect shapes, which the schema reports vaguely. */
function diagnoseEffect(config: InteractConfig, path: ConfigPath, fallback: Issue): Issue[] {
  const resolved = resolveNode(config, path);
  if (!resolved) return [fallback];
  const { local, merged, sharedPath } = resolved;
  const at = (key: string | number): ConfigPath =>
    sharedPath && !(key in local) ? [...sharedPath, key] : [...path, key];
  const issue = (message: string, issuePath = path, hint?: string): Issue => ({
    path: issuePath,
    message,
    severity: 'error',
    code: 'EFFECT_SHAPE',
    hint,
  });

  if (resolved.missingRef) return [fallback];
  const sources = [...SOURCE_KEYS, ...STATE_KEYS].filter((key) => merged[key] != null);
  if (!sources.length && typeof local.effectId !== 'string')
    return [issue('Choose an effect source: a preset, keyframes or a state transition.')];
  if (sources.length > 1)
    return sources.map((key) =>
      issue(`Use one effect source. This effect sets ${sources.join(' and ')}.`, at(key)),
    );

  const kind = effectKind(merged);
  const def = triggerDef(ownerTrigger(config, path));
  if (kind && def && !def.kinds.includes(kind))
    return [
      issue(
        `${EFFECT_KIND_LABELS[kind]} effects can't run on ${def.label}.`,
        path,
        `Use a ${def.kinds.map((k) => EFFECT_KIND_LABELS[k].toLowerCase()).join(' or ')} effect.`,
      ),
    ];

  const issues: Issue[] = [];
  if (kind === 'time') {
    const { effectId: _id, ...body } = merged;
    const parsed = TimeEffect.safeParse(body);
    if (!parsed.success)
      for (const zIssue of parsed.error.issues as ZodLikeIssue[]) {
        const zp = zodPath(zIssue.path);
        issues.push(issue(zIssue.message, zp.length ? [...at(zp[0]), ...zp.slice(1)] : path));
      }
  } else if (kind === 'scrub') {
    for (const key of ['rangeStart', 'rangeEnd']) {
      if (merged[key] == null) continue;
      const parsed = RangeOffset.safeParse(merged[key]);
      if (!parsed.success)
        for (const zIssue of parsed.error.issues as ZodLikeIssue[])
          issues.push(issue(zIssue.message, [...at(key), ...zodPath(zIssue.path)]));
    }
  }
  return issues.length ? issues : [fallback];
}

function pluginIssues(config: InteractConfig): Issue[] {
  const issues: Issue[] = [];
  forEachNode(config, ({ path, node, kind }) => {
    if (kind === 'sequence') return;
    for (const field of pluginFields(node)) {
      if (field === SPLIT_TEXT_FIELD) {
        const result = validateSplitTextPluginConfig(node[field]);
        if (!result.ok)
          for (const error of result.errors)
            issues.push({
              path: [...path, field, ...error.path],
              message: error.message,
              severity: 'error',
              code: 'SPLIT_TEXT',
            });
        else if ((node[field] as Obj).type == null)
          issues.push({
            path: [...path, field, 'type'],
            message: 'Choose a split type. Without one, no spans are created.',
            severity: 'warning',
            code: 'SPLIT_TEXT',
          });
      } else {
        issues.push({
          path: [...path, field],
          message: `Needs app code: register a plugin with Interact.use('${field.slice(1)}', plugin).`,
          severity: 'info',
          code: 'EXTERNAL_PLUGIN',
          hint: 'The playground keeps this field but cannot run it.',
        });
      }
    }
  });
  return issues;
}

function presetIssues(config: InteractConfig): Issue[] {
  const issues: Issue[] = [];
  forEachNode(config, ({ path, node, kind }) => {
    if (kind !== 'effect') return;
    const type = (node.namedEffect as Obj | undefined)?.type;
    if (typeof type !== 'string' || !type) return;
    const preset = getPreset(type);
    if (!preset)
      issues.push({
        path: [...path, 'namedEffect', 'type'],
        message: `“${type}” isn't a preset in @wix/motion-presets.`,
        severity: 'warning',
        code: 'UNKNOWN_PRESET',
        hint: 'A custom preset needs registerEffects() in app code.',
      });
    else if (preset.requiresCode)
      issues.push({
        path: [...path, 'namedEffect', 'type'],
        message: `${type} needs a customEffect function supplied by app code.`,
        severity: 'info',
        code: 'EXTERNAL_CODE',
      });
  });
  return issues;
}

/**
 * `container` is a valid condition type, but neither Interact's runtime nor `generate()` reads it
 * (only `media` and `selector` conditions limit motion), so a used one silently does nothing.
 */
function conditionIssues(config: InteractConfig): Issue[] {
  const used = new Set<string>();
  forEachNode(config, ({ node }) => {
    if (Array.isArray(node.conditions))
      for (const id of node.conditions) if (typeof id === 'string') used.add(id);
  });
  return Object.entries(config.conditions ?? {})
    .filter(([id, condition]) => condition?.type === 'container' && used.has(id))
    .map(([id]) => ({
      path: ['conditions', id, 'type'],
      message:
        'Interact does not evaluate container conditions yet, so motion that uses this one runs at every size.',
      severity: 'warning' as const,
      code: 'CONTAINER_CONDITION',
      hint: 'Use a media condition for viewport sizes, or a selector condition set by app code.',
    }));
}

/**
 * One validation for every way a config changes: file import, JSON drafts and GUI edits.
 * Paths match config locations, so issues can be shown next to their fields.
 */
export function validateConfig(input: unknown): Issue[] {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return [
      { path: [], message: 'The config must be an object.', severity: 'error', code: 'ROOT' },
    ];
  if (!Array.isArray((input as Obj).interactions))
    return [
      {
        path: ['interactions'],
        message: 'The config needs an “interactions” array.',
        severity: 'error',
        code: 'ROOT',
      },
    ];

  ensurePresetsRegistered();
  const config = input as InteractConfig;
  const issues: Issue[] = [];
  // Imported JSON is untrusted: don't walk effect or sequence lists before validation.
  const result = validateInteractConfig(input);
  for (const error of result.errors) {
    const issue: Issue = {
      path: error.path,
      message: error.message,
      severity: error.severity,
      code: error.code,
      hint: error.hint,
    };
    if (error.code === 'SCHEMA_INVALID_UNION' && nodeKind(error.path) === 'effect')
      issues.push(...diagnoseEffect(config, error.path, issue));
    else issues.push(issue);
  }
  if (result.valid)
    issues.push(...pluginIssues(config), ...presetIssues(config), ...conditionIssues(config));

  const seen = new Set<string>();
  return issues
    .filter((issue) => {
      const id = `${pathKey(issue.path)}|${issue.code}|${issue.message}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

/** Parses JSON text and validates it, keeping parse errors as issues. */
export function parseConfigText(text: string): { config?: InteractConfig; issues: Issue[] } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return {
      issues: [
        {
          path: [],
          message: `Invalid JSON: ${(error as Error).message}`,
          severity: 'error',
          code: 'JSON_PARSE',
        },
      ],
    };
  }
  const issues = validateConfig(value);
  return { config: hasErrors(issues) ? undefined : (value as InteractConfig), issues };
}

const REGISTRY_LABELS: Record<string, string> = {
  effects: 'Shared effect',
  sequences: 'Shared sequence',
  conditions: 'Condition',
};

/** A readable location such as “Interaction 1 (hover) › Effect 2 › duration”. */
export function describePath(config: unknown, path: ConfigPath): string {
  const parts: string[] = [];
  for (let i = 0; i < path.length; i++) {
    const segment = path[i];
    const parent = path[i - 1];
    const next = path[i + 1];
    if (typeof segment === 'number') {
      if (parent === 'interactions') {
        const trigger = (getAt(config, path.slice(0, i + 1)) as Obj | undefined)?.trigger;
        parts.push(`Interaction ${segment + 1}${trigger ? ` (${trigger})` : ''}`);
      } else if (parent === 'effects') parts.push(`Effect ${segment + 1}`);
      else if (parent === 'sequences') parts.push(`Sequence ${segment + 1}`);
      else parts.push(`#${segment + 1}`);
    } else if (i === 1 && parent && REGISTRY_LABELS[parent]) {
      parts.push(`${REGISTRY_LABELS[parent]} “${segment}”`);
    } else if (
      typeof next === 'number' &&
      ['interactions', 'effects', 'sequences'].includes(segment)
    ) {
      continue;
    } else if (!(i === 0 && REGISTRY_LABELS[segment] && next !== undefined)) {
      parts.push(segment);
    }
  }
  return parts.join(' › ') || 'Config';
}
