import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import ejs from 'ejs';
import { marked } from 'marked';
import { readChapter, renderArticle, renderCode } from './markdown.js';

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const write = (path, contents) => {
  mkdirSync(dirname(`dist/${path}`), { recursive: true });
  writeFileSync(`dist/${path}`, contents);
};

function navigation() {
  const sections = parse(read('navigation.yaml'));
  const remaining = new Set(readdirSync('content').filter((name) => name.endsWith('.md')));
  const ids = new Set();
  for (const section of sections) {
    if (!section.id || ids.has(section.id) || !section.label || !section.chapters?.length) {
      throw new Error(`Invalid section: ${section.id}`);
    }
    ids.add(section.id);
    section.chapters = section.chapters.map((id) => {
      if (!/^[a-z0-9-]+$/.test(id) || !remaining.delete(`${id}.md`)) {
        throw new Error(`Invalid, missing or duplicate chapter: ${id}`);
      }
      const chapter = readChapter(read(`content/${id}.md`));
      return { ...chapter, id, section: section.id, href: `${id}.html` };
    });
  }
  if (remaining.size) throw new Error(`Missing from navigation.yaml: ${[...remaining]}`);
  return sections;
}

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => posix.join(file.parentPath.replaceAll('\\', '/'), file.name))
    .sort();
}

export function build() {
  const sections = navigation();
  const pages = sections.flatMap((section) => section.chapters);
  const assets = [...files('visual-examples'), ...files('design-system/docs')];
  const hash = createHash('sha256');
  for (const file of assets) hash.update(readFileSync(file));
  const version = parseInt(hash.digest('hex').slice(0, 10), 16);

  const icons = new Map(files('templates/icons').map((file) => [file, read(file)]));
  function icon(name) {
    const svg = icons.get(`templates/icons/${name}.svg`);
    if (!svg) throw new Error(`Unknown icon: ${name}`);
    return svg;
  }
  const templates = new Map();
  function render(name, data) {
    const filename = `templates/${name}.ejs`;
    if (!templates.has(name)) templates.set(name, ejs.compile(read(filename), { filename }));
    return templates.get(name)({ ...data, icon, version });
  }

  // Keep the previous preview intact if parsing or rendering an edit fails.
  const output = new Map();
  output.set('index.html', render('index', { first: pages[0] }));
  pages.forEach((page, i) => {
    try {
      const section = sections.find((s) => s.id === page.section);
      const article = renderArticle(page, section, render, icon);
      output.set(
        `chapters-v2/${page.href}`,
        render('chapter', {
          ...article,
          page,
          previous: pages[i - 1],
          next: pages[i + 1] ?? pages[0],
          nextLabel: pages[i + 1] ? 'Next chapter' : 'Back to the start',
          sidebar: render('sidebar', { sections, page, base: '' }),
        }),
      );
    } catch (error) {
      throw new Error(`Failed to render ${page.id}.md`, { cause: error });
    }
  });

  const preview = pages.find((p) => p.id === 'click-hover') ?? pages[0];
  const sidebar = render('sidebar', { sections, page: preview, base: '../../chapters-v2/' });
  const samples = marked
    .lexer(read('design-system/docs/code-samples.md'))
    .filter((t) => t.type === 'code');
  const solo = renderCode([samples.pop()], render);
  const tabbed = renderCode(samples, render);
  for (const file of assets) {
    if (file.endsWith('.md')) continue;
    if (!file.endsWith('.html')) {
      output.set(file, readFileSync(file));
      continue;
    }
    let html = read(file).replace(/\?v=\d+/g, `?v=${version}`);
    if (file.startsWith('design-system/')) {
      html = ejs.render(html, { sidebar, tabbed, solo }, { filename: file });
    }
    output.set(file, html);
  }

  rmSync('dist', { recursive: true, force: true });
  for (const [path, contents] of output) write(path, contents);
  console.log(`Built ${pages.length} chapters in apps/docs/dist`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
