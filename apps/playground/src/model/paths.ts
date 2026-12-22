/** Exact location of a node in an `InteractConfig`, in the same form Interact Validate reports. */
export type ConfigPath = readonly (string | number)[];

type Container = Record<string | number, unknown>;

export function getAt(root: unknown, path: ConfigPath): unknown {
  let node = root;
  for (const segment of path) {
    if (node == null || typeof node !== 'object') return undefined;
    node = (node as Container)[segment];
  }
  return node;
}

/** Replaces the node at `path`. In objects, `undefined` deletes the key. */
export function setAt<T>(root: T, path: ConfigPath, value: unknown): T {
  if (path.length === 0) return value as T;
  const [head, ...rest] = path;
  const child = setAt(getAt(root, [head]), rest, value);
  if (Array.isArray(root)) {
    const copy = root.slice();
    copy[head as number] = child;
    return copy as T;
  }
  const object = (root && typeof root === 'object' ? root : {}) as Record<string, unknown>;
  if (child === undefined) {
    const { [head]: _removed, ...others } = object;
    return others as T;
  }
  return { ...object, [head]: child } as T;
}

/** Shallow-merges `patch` into the object at `path`; `undefined` values delete keys. */
export function patchAt<T>(root: T, path: ConfigPath, patch: Record<string, unknown>): T {
  const current = getAt(root, path);
  const next: Record<string, unknown> = {
    ...(current && typeof current === 'object' ? (current as Record<string, unknown>) : {}),
  };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  return setAt(root, path, next);
}

/** Removes an array item or object key. Empty optional containers are left for the caller to prune. */
export function removeAt<T>(root: T, path: ConfigPath): T {
  const parentPath = path.slice(0, -1);
  const last = path[path.length - 1];
  const parent = getAt(root, parentPath);
  if (Array.isArray(parent)) {
    return setAt(
      root,
      parentPath,
      parent.filter((_, i) => i !== last),
    );
  }
  return setAt(root, path, undefined);
}

export function insertAt<T>(root: T, listPath: ConfigPath, index: number, value: unknown): T {
  const list = getAt(root, listPath);
  const copy = Array.isArray(list) ? list.slice() : [];
  copy.splice(Math.max(0, Math.min(index, copy.length)), 0, value);
  return setAt(root, listPath, copy);
}

export function moveAt<T>(root: T, path: ConfigPath, to: number): T {
  const listPath = path.slice(0, -1);
  const from = path[path.length - 1] as number;
  const list = getAt(root, listPath);
  if (!Array.isArray(list) || to < 0 || to >= list.length || to === from) return root;
  const copy = list.slice();
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return setAt(root, listPath, copy);
}

export function samePath(a: ConfigPath | null | undefined, b: ConfigPath | null | undefined) {
  return !!a && !!b && a.length === b.length && a.every((segment, i) => segment === b[i]);
}

export function startsWith(path: ConfigPath, prefix: ConfigPath): boolean {
  return prefix.length <= path.length && prefix.every((segment, i) => segment === path[i]);
}

export function pathKey(path: ConfigPath): string {
  return path.join('.');
}

function shiftIndex(path: ConfigPath, depth: number, shift: (index: number) => number): ConfigPath {
  const index = path[depth];
  if (typeof index !== 'number') return path;
  const next = shift(index);
  return next === index ? path : [...path.slice(0, depth), next, ...path.slice(depth + 1)];
}

/** Where `path` points after the list item at `removed` is taken out, or null if it was inside it. */
export function pathAfterRemove(path: ConfigPath, removed: ConfigPath): ConfigPath | null {
  if (startsWith(path, removed)) return null;
  const depth = removed.length - 1;
  const index = removed[depth];
  if (typeof index !== 'number' || !startsWith(path, removed.slice(0, depth))) return path;
  return shiftIndex(path, depth, (i) => (i > index ? i - 1 : i));
}

export function pathAfterInsert(path: ConfigPath, listPath: ConfigPath, index: number): ConfigPath {
  if (path.length <= listPath.length || !startsWith(path, listPath)) return path;
  return shiftIndex(path, listPath.length, (i) => (i >= index ? i + 1 : i));
}

export function pathAfterMove(path: ConfigPath, moved: ConfigPath, to: number): ConfigPath {
  const depth = moved.length - 1;
  const from = moved[depth] as number;
  if (!startsWith(path, moved.slice(0, depth)) || path.length <= depth) return path;
  return shiftIndex(path, depth, (i) => {
    if (i === from) return to;
    if (from < to && i > from && i <= to) return i - 1;
    if (from > to && i >= to && i < from) return i + 1;
    return i;
  });
}

export function pathAfterRename(path: ConfigPath, registry: string, from: string, to: string) {
  return path[0] === registry && path[1] === from ? [registry, to, ...path.slice(2)] : path;
}
