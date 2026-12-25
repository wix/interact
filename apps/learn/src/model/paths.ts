/** A location in a config, e.g. `['interactions', 0, 'effects', 1, 'key']`. */
export type ConfigPath = (string | number)[];

export type Obj = Record<string, unknown>;

export function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getAt(root: unknown, path: ConfigPath): unknown {
  let node = root;
  for (const segment of path) {
    if (node == null || typeof node !== 'object') return undefined;
    node = (node as Record<string | number, unknown>)[segment];
  }
  return node;
}

/**
 * Returns a copy of `root` with `value` at `path`, sharing every branch it does not touch.
 * `undefined` deletes an object member. Missing objects along the way are created.
 */
export function setAt<T>(root: T, path: ConfigPath, value: unknown): T {
  if (!path.length) return value as T;
  const [head, ...rest] = path;
  const node = (root ?? (typeof head === 'number' ? [] : {})) as Record<string | number, unknown>;
  const copy = (Array.isArray(node) ? [...node] : { ...node }) as Record<string | number, unknown>;
  const child = rest.length ? setAt(node[head], rest, value) : value;
  if (child === undefined && !Array.isArray(copy)) delete copy[head];
  else copy[head] = child;
  return copy as T;
}

export function pathKey(path: ConfigPath): string {
  return JSON.stringify(path);
}

export function samePath(a: ConfigPath, b: ConfigPath): boolean {
  return pathKey(a) === pathKey(b);
}

/** A path as config readers write it: `interactions[0].effects[0].key`, `effects["photo-zoom"]`. */
export function pathLabel(path: ConfigPath): string {
  return path
    .map((segment, i) => {
      if (typeof segment === 'number') return `[${segment}]`;
      if (/^[A-Za-z_$][\w$]*$/.test(segment)) return i === 0 ? segment : `.${segment}`;
      return `[${JSON.stringify(segment)}]`;
    })
    .join('');
}
