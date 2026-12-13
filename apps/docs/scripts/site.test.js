import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { parse } from 'yaml';
import { highlights } from './highlights.js';
import { readChapter } from './markdown.js';

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const chapters = parse(read('navigation.yaml')).flatMap((section) => section.chapters);
const filenames = chapters.map((id) => `${id}.html`);
const pages = new Map(
  filenames.map((name) => [name, new JSDOM(read(`dist/chapters-v2/${name}`)).window.document]),
);

test('chapter URLs, both menus, and chapter controls follow navigation.yaml', () => {
  assert.deepEqual(readdirSync('dist/chapters-v2').sort(), filenames.toSorted());
  const index = new JSDOM(read('dist/index.html')).window.document;
  assert.equal(index.querySelector('link[rel=canonical]').href, `chapters-v2/${filenames[0]}`);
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

test('local assets, demos and chapter fragments resolve under the Pages subpath', () => {
  for (const [name, doc] of pages) {
    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);
    assert.equal(ids.length, new Set(ids).size, `Duplicate id in ${name}`);
    assert.equal(doc.querySelectorAll('h1').length, 1);
    assert.equal(doc.querySelectorAll('.lead').length, 1);
    assert.equal(
      doc.querySelectorAll('.ch-runway').length,
      doc.querySelectorAll('#chRelease').length,
    );
    for (const node of doc.querySelectorAll('[href], [src]')) {
      const href = node.getAttribute('href') ?? node.getAttribute('src');
      const url = new URL(href, `https://example.org/interact/docs/chapters-v2/${name}`);
      if (url.origin !== 'https://example.org') continue;
      const message = `${name} → ${href}`;
      assert.ok(url.pathname.startsWith('/interact/docs/'), message);
      const path = decodeURIComponent(url.pathname.slice('/interact/docs/'.length));
      assert.ok(existsSync(join('dist', path)), message);
      if (url.hash) {
        const target = pages.get(path.slice('chapters-v2/'.length));
        assert.ok(target?.getElementById(decodeURIComponent(url.hash.slice(1))), message);
      }
      if (node.tagName === 'IFRAME') assert.ok(node.title && node.dataset.vxName, message);
    }
  }
});

test('each fenced snippet renders as a single text node with valid custom highlight ranges', () => {
  for (const [name, doc] of pages) {
    const { blocks } = readChapter(read(`content/${name.replace(/\.html$/, '.md')}`));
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
