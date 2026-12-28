import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { readChapter, renderArticle } from './markdown.js';
import { packageDocs } from './routes.js';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { parse } from 'yaml';
import { highlights } from './highlights.js';
import { navigation } from './build.js';
import { config as motion } from '../design-system/docs/docs-motion-config.js';

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const chapters = parse(read('navigation.yaml')).flatMap((section) => section.chapters);
const sources = new Map(navigation().flatMap((s) => s.chapters.map((p) => [p.href, p])));
const filenames = chapters.map((id) => (id === 'introduction' ? './' : `${id}.html`));
const filename = (href) => (href === './' ? 'index.html' : href);
const pages = new Map(
  filenames.map((name) => [name, new JSDOM(read(`dist/${filename(name)}`)).window.document]),
);

test('chapter URLs, both menus, and chapter controls follow navigation.yaml', () => {
  assert.deepEqual(
    readdirSync('dist')
      .filter((name) => name.endsWith('.html'))
      .sort(),
    filenames.map(filename).sort(),
  );
  for (const [name, doc] of pages) {
    const i = filenames.indexOf(name);
    for (const selector of ['.panel-link', '.dnm-link']) {
      assert.deepEqual(
        [...doc.querySelectorAll(selector)].map((a) => a.href),
        filenames,
        name,
      );
    }
    assert.equal(doc.querySelector('.panel-link[aria-current]').href, name);
    assert.equal(doc.querySelector('.dnm-item[aria-current] a').href, name);
    for (const prev of doc.querySelectorAll('.nav-prev, .chnav.prev')) {
      assert.equal(prev.getAttribute('href'), filenames[i - 1] ?? null, name);
    }
    for (const next of doc.querySelectorAll('.pill-next, .chnav.next')) {
      assert.equal(next.href, filenames[(i + 1) % filenames.length], name);
    }
  }
});

test('desktop keyboard users can enter each chapter panel and return to its section', () => {
  const { window } = new JSDOM(read('dist/installation.html'), {
    runScripts: 'outside-only',
  });
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  window.eval(read('dist/design-system/docs/docs-nav.js'));
  const nav = window.document.getElementById('docsNav');
  window.mountDocsNav(nav);
  function press(key, shiftKey = false) {
    window.document.activeElement.dispatchEvent(
      new window.KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }),
    );
  }
  for (const item of nav.querySelectorAll('.rail-item')) {
    item.focus();
    const panel = nav.querySelector('.panel-inner:not([hidden])');
    assert.equal(panel.dataset.section, item.dataset.section);
    press('Tab');
    assert.equal(window.document.activeElement, panel.querySelector('.panel-link'));
    press('Tab', true);
    assert.equal(window.document.activeElement, item);
    press('Tab');
    press('Escape');
    assert.equal(window.document.activeElement, item);
    assert.ok(!nav.querySelector('.docs-nav').classList.contains('open'));
    if (item.nextElementSibling) {
      item.blur();
      item.focus();
      const links = panel.querySelectorAll('.panel-link');
      links[links.length - 1].focus();
      press('Tab');
      assert.equal(window.document.activeElement, item.nextElementSibling);
    }
  }
  window.close();
});

test('local assets, demos and chapter fragments resolve under the Pages subpath', () => {
  for (const [name, doc] of pages) {
    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);
    assert.equal(ids.length, new Set(ids).size, `Duplicate id in ${name}`);
    assert.equal(doc.querySelectorAll('h1').length, 1);
    assert.equal(doc.querySelectorAll('.lead').length, 1);
    assert.equal(
      doc.querySelectorAll('.ch-runway').length,
      doc.querySelectorAll('.ch-hero').length,
    );
    for (const node of doc.querySelectorAll('[href], [src]')) {
      const href = node.getAttribute('href') ?? node.getAttribute('src');
      const url = new URL(href, `https://example.org/interact/docs/${name}`);
      if (url.origin !== 'https://example.org') continue;
      const message = `${name} → ${href}`;
      assert.ok(url.pathname.startsWith('/interact/docs/'), message);
      const path = decodeURIComponent(url.pathname.slice('/interact/docs/'.length));
      assert.ok(existsSync(join('dist', path)), message);
      if (url.hash) {
        const target = pages.get(path || './');
        assert.ok(target?.getElementById(decodeURIComponent(url.hash.slice(1))), message);
      }
      if (node.tagName === 'IFRAME') assert.ok(node.title && node.dataset.vxName, message);
    }
  }
});

test('each fenced snippet renders as a single text node with valid custom highlight ranges', () => {
  for (const [name, doc] of pages) {
    const { blocks } = sources.get(name);
    const fences = blocks.filter((t) => t.type === 'code');
    const snippets = [...doc.querySelectorAll('pre > code')];
    assert.deepEqual(
      snippets.map((code) => code.textContent),
      fences.map((t) => t.text),
      name,
    );
    for (const code of snippets) {
      assert.equal(code.childNodes.length, 1, name);
      assert.equal(code.firstChild.nodeType, 3, name);
      const ranges = JSON.parse(code.dataset.highlights);
      for (const [start, end] of Object.values(ranges).flat()) {
        assert.ok(start >= 0 && start < end && end <= code.textContent.length, name);
      }
    }
    for (const block of doc.querySelectorAll('.codeblock')) {
      const tabs = [...block.querySelectorAll('.codetab')];
      assert.ok(tabs.length > 1, name);
      assert.equal(block.querySelectorAll('pre:not([hidden])').length, 1);
      assert.deepEqual(
        tabs.map((t) => t.dataset.lang),
        [...block.querySelectorAll('pre')].map((t) => t.dataset.lang),
        name,
      );
    }
  }
});

test('offsets address original UTF-16 text, including markup and emoji', () => {
  const text = `// 🎉\nconst config: InteractConfig = { key: '<div>&', duration: 300 };`;
  const ranges = highlights(text, 'ts');
  const tokens = (color) => ranges[color].map((range) => text.slice(...range));
  assert.deepEqual(tokens('comment'), ['// 🎉']);
  assert.deepEqual(tokens('string'), ["'<div>&'"]);
  assert.deepEqual(tokens('type'), ['InteractConfig']);
  assert.ok(tokens('keyword').includes('key'));
  assert.deepEqual(tokens('number'), ['300']);
  assert.deepEqual(highlights('plain', 'text'), {});
});

test('old chapter bookmarks preserve queries and fragments under the Pages subpath', () => {
  for (const [i, id] of chapters.entries()) {
    const path = `chapters-v2/${id}.html`;
    const doc = new JSDOM(read('dist/' + path)).window.document;
    const root = 'https://example.org/interact/docs/';
    const expected = new URL(filenames[i], root);
    assert.equal(
      new URL(doc.querySelector('link[rel=canonical]').href, root + path).href,
      expected.href,
    );
    let target;
    runInNewContext(doc.querySelector('script').textContent, {
      location: {
        search: '?from=old',
        hash: '#overview',
        replace(value) {
          target = value;
        },
      },
    });
    assert.equal(new URL(target, root + path).href, expected.href + '?from=old#overview');
  }
});

test('every former package route and raw Markdown URL still works', () => {
  const script = new JSDOM(read('dist/index.html')).window.document.querySelector(
    'script',
  ).textContent;
  function redirect(hash, ...changes) {
    let path;
    const window = new EventTarget();
    const location = {
      hash,
      replace: (value) => {
        path = value;
      },
    };
    runInNewContext(script, { window, location });
    for (const change of changes) {
      location.hash = change;
      window.dispatchEvent(new Event('hashchange'));
    }
    return path;
  }
  assert.equal(redirect('', '#what'), undefined);
  assert.equal(redirect('', '#what', '#/api'), 'api.html');
  const files = readdirSync(packageDocs, { recursive: true }).filter((path) =>
    path.endsWith('.md'),
  );
  for (const file of files) {
    assert.equal(read(join('dist/docs', file)), read(join(packageDocs, file)));
    const route = file.replaceAll('\\', '/').replace(/(?:^|\/)README\.md$|\.md$/, '');
    const target = redirect('#/' + route);
    if (!route) {
      assert.equal(target, undefined);
      continue;
    }
    const [path, id] = target.split('#');
    const doc = pages.get(path || './');
    assert.ok(doc && (!id || doc.getElementById(id)), route);
  }
  assert.equal(redirect('#api'), 'api.html');
  assert.equal(redirect('#/api'), 'api.html');
  assert.equal(
    redirect('#/api/functions#generateconfig-options'),
    'api-functions.html#generateconfig-options',
  );
  assert.equal(redirect('#/guides/plugins#async-plugins'), 'plugins.html#async');
  assert.equal(redirect('#/integration/react/'), 'html-integration.html#react');
  for (const fragment of ['quick-start', 'unknown-heading', 'constructor']) {
    assert.equal(redirect('#/integration/react#' + fragment), 'html-integration.html#react');
  }
  assert.equal(redirect('#/guides/plugins#how'), 'plugins.html#how');
  assert.equal(redirect('#/guides/plugins#overview'), 'plugins.html#overview');
  assert.equal(redirect('#/api/functions#missing'), 'api-functions.html');
  assert.equal(redirect('#/guides/getting-started'), 'installation.html');
  for (const hash of ['', '#overview', '#what', '#/constructor', '#//other.example.com']) {
    assert.equal(redirect(hash), undefined);
  }
});

test('search covers every chapter and links to existing headings', () => {
  const entries = JSON.parse(read('dist/search.json'));
  assert.deepEqual(
    entries.filter((e) => !e.heading).map((e) => e.href),
    filenames,
  );
  assert.ok(entries.some((e) => e.href === 'api-interact-class.html#interactgetinstancekey'));
  for (const { href } of entries) {
    const [name, id] = href.split('#');
    assert.ok(pages.has(name) && (!id || pages.get(name).getElementById(id)), href);
  }
});

test('page motion has generated CSS and every wrapped element has an interaction', () => {
  const css = read('dist/design-system/docs/docs-motion.css');
  const keys = motion.interactions.flatMap((i) => [i.key, ...i.effects.map((e) => e.key ?? i.key)]);
  for (const key of keys.filter((key) => !key.endsWith('[]'))) {
    assert.ok(css.includes(`[data-interact-key="${key}"]`), key);
  }
  for (const [name, doc] of pages) {
    for (const el of doc.querySelectorAll('interact-element')) {
      const key = el.getAttribute('data-interact-key').replace(/\[\d+\]$/, '[]');
      assert.ok(keys.includes(key), `${name} → ${key}`);
    }
  }
});

test('Markdown lint rejects unsupported callouts, broken tabs and invalid demo blocks', () => {
  const parseChapter = (body) => readChapter('# Test\n\nLead.\n\n' + body);
  assert.throws(() => parseChapter('> [!TYPO]\n> Typo'), /callout/);
  assert.throws(() => parseChapter('```ts One\nlet x\n```\n\n```ts\nlet y\n```'), /tab group/);
  assert.throws(
    () => renderArticle(parseChapter('::: hero bad\n\n:::'), {}, () => ''),
    /Invalid demo/,
  );
  const hero = parseChapter('::: hero\n\n[Demo](../../visual-examples/demo.html "Demo")\n\n:::');
  assert.throws(
    () => renderArticle({ ...hero, source: 'content/guides/test.md' }, {}, () => ''),
    /::: release/,
  );
});
