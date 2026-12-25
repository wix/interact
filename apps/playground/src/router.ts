import { getComponent } from '@wix/interact-scenes';

/** Try shows the scene alone; Edit adds the interaction list, settings and dock. */
export type EditorMode = 'try' | 'edit';

export type Route = { view: 'gallery' } | { view: 'editor'; id: string; mode: EditorMode };

/** `#/try/<id>` and `#/edit/<id>` open an example; anything else shows the gallery. */
export function parseRoute(hash: string): Route {
  const match = /^#\/(try|edit)\/([\w-]+)$/.exec(hash);
  if (match && getComponent(match[2]))
    return { view: 'editor', id: match[2], mode: match[1] as EditorMode };
  return { view: 'gallery' };
}

export function routeHash(route: Route): string {
  return route.view === 'gallery' ? '#/' : `#/${route.mode}/${route.id}`;
}
