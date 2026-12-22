import { z } from 'zod';
import { Interact } from '@wix/interact';
import type { Path, SemanticIssue } from '../types';
import { isPluginKey, PLUGIN_PREFIX } from '../schema/plugins';
import { issue } from './issue';

type JSONSchema = { [keyword: string]: unknown };

// Optional so an older `@wix/interact` (no schema registry) only skips the check.
type PluginRegistry = {
  getPlugin?: (name: string) => unknown;
  getPluginSchema?: (name: string) => JSONSchema | undefined;
};

type ZodIssue = z.core.$ZodIssue;

const MAX_VALUE_LENGTH = 80;

// JSON Schema → zod, once per schema object. A schema zod cannot convert is kept as its error.
const converted = new WeakMap<JSONSchema, z.ZodType | Error>();

function convert(schema: JSONSchema): z.ZodType | Error {
  let result = converted.get(schema);
  if (!result) {
    try {
      result = z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0]);
    } catch (error) {
      result = error instanceof Error ? error : new Error(String(error));
    }
    converted.set(schema, result);
  }
  return result;
}

// A branch that rejects the value as a whole (wrong type, or not one of its values), rather than
// something inside it.
const rejectsWhole = (issues: ZodIssue[]) =>
  issues.every(
    ({ code, path }) => path.length === 0 && (code === 'invalid_type' || code === 'invalid_value'),
  );

// Zod reports a failed `anyOf` as one `invalid_union` holding every branch's issues. Keep only the
// branch closest to matching: one that fails inside the value over one that rejects it whole, then
// the fewest issues, then the first (schemas list the branch to report first).
function flattenIssues(issues: ZodIssue[], base: PropertyKey[] = []): ZodIssue[] {
  return issues.flatMap((zodIssue) => {
    const path = [...base, ...zodIssue.path];
    if (zodIssue.code !== 'invalid_union' || !zodIssue.errors.length) {
      return [{ ...zodIssue, path } as ZodIssue];
    }
    const branches = zodIssue.errors.map((branch) => ({
      mismatch: Number(rejectsWhole(branch)),
      issues: flattenIssues(branch, path),
    }));
    const closer = (a: (typeof branches)[number], b: (typeof branches)[number]) =>
      b.mismatch < a.mismatch || (b.mismatch === a.mismatch && b.issues.length < a.issues.length)
        ? b
        : a;
    return branches.reduce(closer).issues;
  });
}

// The schema nodes a value at `path` is checked against (following properties, items and
// allOf/anyOf/oneOf), for their descriptions and declared properties.
function schemaNodesAt(schema: JSONSchema, path: PropertyKey[]): JSONSchema[] {
  const expand = (node: JSONSchema): JSONSchema[] => [
    node,
    ...['allOf', 'anyOf', 'oneOf'].flatMap((keyword) =>
      Array.isArray(node[keyword]) ? (node[keyword] as JSONSchema[]).flatMap(expand) : [],
    ),
  ];
  let nodes = expand(schema);
  for (const segment of path) {
    nodes = nodes
      .flatMap((node): unknown[] => {
        if (typeof segment === 'number') {
          return [node.items];
        }
        const properties = node.properties as Record<string, unknown> | undefined;
        return [properties?.[segment as string]];
      })
      .filter((node): node is JSONSchema => typeof node === 'object' && node !== null)
      .flatMap(expand);
    if (!nodes.length) break;
  }
  return nodes;
}

const describe = (nodes: JSONSchema[]) =>
  nodes.map(({ description }) => description).find((d): d is string => typeof d === 'string');

const declaredProperties = (nodes: JSONSchema[]) => [
  ...new Set(nodes.flatMap(({ properties }) => Object.keys(properties ?? {}))),
];

function valueAt(value: unknown, path: PropertyKey[]): unknown {
  return path.reduce<unknown>(
    (current, segment) =>
      current !== null && typeof current === 'object'
        ? (current as Record<PropertyKey, unknown>)[segment]
        : undefined,
    value,
  );
}

function formatValue(value: unknown): string {
  const text = typeof value === 'function' ? 'a function' : JSON.stringify(value);
  if (text === undefined) return String(value);
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
}

const label = (field: string, path: PropertyKey[]) =>
  path.reduce<string>(
    (text, segment) =>
      typeof segment === 'number' ? `${text}[${segment}]` : `${text}.${String(segment)}`,
    field,
  );

const withHint = (semanticIssue: SemanticIssue, hint: string | undefined): SemanticIssue =>
  hint ? { ...semanticIssue, hint } : semanticIssue;

function toSemanticIssues(
  fieldPath: Path,
  field: string,
  schema: JSONSchema,
  value: unknown,
  zodIssue: ZodIssue,
): SemanticIssue[] {
  const relative = zodIssue.path;
  const issuePath = [...fieldPath, ...relative] as Path;

  if (zodIssue.code === 'unrecognized_keys') {
    const nodes = schemaNodesAt(schema, relative);
    const known = declaredProperties(nodes);
    return zodIssue.keys.map((key) =>
      issue(
        [...issuePath, key],
        'PLUGIN_UNKNOWN_PROPERTY',
        `'${key}' is not a property of \`${label(field, relative)}\`` +
          (known.length ? ` (expected one of ${known.join(', ')}).` : '.'),
        'warning',
      ),
    );
  }

  const received = valueAt(value, relative);
  const message =
    received === undefined && zodIssue.code === 'invalid_type'
      ? `\`${label(field, relative)}\` is required (expected ${zodIssue.expected}).`
      : `\`${label(field, relative)}\`: ${zodIssue.message}; got ${formatValue(received)}.`;
  const hint = relative.length ? describe(schemaNodesAt(schema, relative)) : undefined;

  return [withHint(issue(issuePath, 'PLUGIN_INVALID_VALUE', message, 'error'), hint)];
}

// Every `$<name>` field of an interaction or effect, against the schema of the plugin registered
// under `<name>` (see `Interact.use()` and `Interact.getPluginSchema()`).
export function checkPluginFields(path: Path, node: object): SemanticIssue[] {
  const registry = Interact as unknown as PluginRegistry;
  if (!registry.getPluginSchema) return [];

  return Object.entries(node).flatMap(([field, value]) => {
    if (!isPluginKey(field)) return [];

    const name = field.slice(PLUGIN_PREFIX.length);
    const fieldPath = [...path, field];

    if (!registry.getPlugin?.(name)) {
      return [
        issue(
          fieldPath,
          'PLUGIN_NOT_REGISTERED',
          `No plugin is registered as '${name}', so \`${field}\` is not checked. Register it with Interact.use('${name}', plugin) before validating.`,
          'info',
        ),
      ];
    }

    const schema = registry.getPluginSchema!(name);
    if (!schema) return [];

    const validator = convert(schema);
    if (validator instanceof Error) {
      return [
        issue(
          fieldPath,
          'PLUGIN_SCHEMA_UNSUPPORTED',
          `The schema of plugin '${name}' cannot be used, so \`${field}\` is not checked: ${validator.message}.`,
          'warning',
        ),
      ];
    }

    const result = validator.safeParse(value);
    if (result.success) return [];

    const seen = new Set<string>();
    return flattenIssues(result.error.issues)
      .flatMap((zodIssue) => toSemanticIssues(fieldPath, field, schema, value, zodIssue))
      .filter(({ path: issuePath, message }) => {
        const id = `${issuePath.join('.')}\u0000${message}`;
        return !seen.has(id) && Boolean(seen.add(id));
      });
  });
}
