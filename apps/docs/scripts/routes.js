import { existsSync } from 'node:fs';
import { posix } from 'node:path';

export const packageDocs = '../../packages/interact/docs';
export const apiDir = packageDocs + '/api';

// The old HashRouter used package-relative paths, including directory indexes.
const legacyRoutes = {
  guides: 'what-is-an-interaction',
  'guides/getting-started': 'installation',
  'guides/understanding-triggers': 'what-is-a-trigger',
  'guides/effects-and-animations': 'what-are-effects',
  'guides/configuration-structure': 'config-object',
  'guides/custom-elements': 'html-integration#web',
  'guides/lists-and-dynamic-content': 'using-lists',
  'guides/state-management': 'click-hover#state',
  'guides/conditions-and-media-queries': 'understanding-conditions',
  'guides/plugins': 'plugins',
  'guides/sequences': 'using-sequences',
  examples: 'final-result',
  'examples/entrance-animations': 'viewenter#examples',
  'examples/click-interactions': 'click-hover#click',
  'examples/hover-effects': 'click-hover#hover',
  'examples/list-patterns': 'using-lists#entrance',
  integration: 'html-integration',
  'integration/react': 'html-integration#react',
  advanced: 'plugins',
};

export function apiSlug(file) {
  return file === 'README' ? 'api' : `api-${file}`;
}

const guideAnchors = {
  'guides/conditions-and-media-queries#reduced-motion-policy': 'understanding-conditions#reduced',
  'guides/lists-and-dynamic-content#dynamic-list-management': 'using-lists#dynamic',
  'guides/plugins#async-plugins': 'plugins#async',
  'guides/plugins#deferring-plugins': 'plugins#defer',
  'guides/plugins#plugin-value-schemas': 'plugins#schema',
  'guides/plugins#ssr-styling-fouc-prevention': 'plugins#css',
  'guides/sequences#stagger-in-generated-css': 'using-sequences#generated-css',
};

export function chapterUrl(id) {
  return id === 'introduction' ? './' : id + '.html';
}

function toHtml(target) {
  return target.replace(/^[\w-]+/, '$&.html');
}

export function redirects(pages) {
  const targets = { ...legacyRoutes, ...guideAnchors };
  for (const page of pages.filter((p) => p.section === 'api')) {
    const name = posix.basename(page.source, '.md');
    targets[name === 'README' ? 'api' : `api/${name}`] = page.id;
  }
  return Object.fromEntries(
    Object.entries(targets).map(([route, target]) => [route, toHtml(target)]),
  );
}

// Keep relative Markdown links useful on GitHub and in the npm package.
export function chapterHref(href, source) {
  if (!/^[./\w-]+\.md(?:#|$)/.test(href)) return href;
  const [file, anchor] = href.split('#');
  const path = posix.join(posix.dirname(source), file);
  if (!existsSync(path)) throw new Error(`Missing Markdown link in ${source}: ${href}`);
  const name = posix.basename(path, '.md');
  const fragment = anchor ? '#' + anchor : '';
  if (posix.dirname(path) === apiDir) return apiSlug(name) + '.html' + fragment;
  if (path.startsWith('content/')) return chapterUrl(name) + fragment;
  const route = posix.relative(packageDocs, path).replace(/(?:\/README)?\.md$/, '');
  const target = anchor ? guideAnchors[route + fragment] : legacyRoutes[route];
  if (!target) throw new Error(`Unknown package link: ${href}`);
  return toHtml(target);
}
