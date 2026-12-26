import { getComponent } from '@wix/interact-scenes';

/** Try shows the scene alone; Edit adds the interaction list, settings and dock. */
export type EditorMode = 'try' | 'edit';

export type Route =
  | { view: 'gallery' }
  | {
      view: 'editor';
      id: string;
      mode: EditorMode;
      /**
       * Config JSON handed over in the address (`#/edit/<id>?config=<payload>`), as the learn app
       * sends it. Loaded once into the example's draft; the address then drops it.
       */
      config?: string;
    };

/** Base64url of UTF-8 text back to the text, or `undefined` if it is not that. */
export function decodeConfigPayload(payload: string): string | undefined {
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    return new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    );
  } catch {
    return undefined;
  }
}

/**
 * `#/try/<id>` and `#/edit/<id>` open an example; anything else shows the gallery. An edit route
 * may carry a config to load, `#/edit/<id>?config=<base64url JSON>`; one that does not decode
 * opens the example as it is.
 */
export function parseRoute(hash: string): Route {
  const match = /^#\/(try|edit)\/([\w-]+)$/.exec(hash);
  if (match && getComponent(match[2]))
    return { view: 'editor', id: match[2], mode: match[1] as EditorMode };
  const handoff = /^#\/edit\/([\w-]+)\?config=([\w-]*)$/.exec(hash);
  if (handoff && getComponent(handoff[1])) {
    const config = decodeConfigPayload(handoff[2]);
    return { view: 'editor', id: handoff[1], mode: 'edit', ...(config ? { config } : {}) };
  }
  return { view: 'gallery' };
}

/** The address of a route. A handed-over config is never written back into it. */
export function routeHash(route: Route): string {
  return route.view === 'gallery' ? '#/' : `#/${route.mode}/${route.id}`;
}
