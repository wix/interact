import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiDir, apiSlug, chapterUrl, packageDocs, redirects } from './routes.js';
import { parse } from 'yaml';
import ejs from 'ejs';
import { marked } from 'marked';
import { generate } from '@wix/interact/web';
import { readChapter, renderArticle, renderCode } from './markdown.js';

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const write = (path, contents) => {
  mkdirSync(dirname(`dist/${path}`), { recursive: true });
  writeFileSync(`dist/${path}`, contents);
};

export function navigation() {
  const sections = parse(read('navigation.yaml'));
  const remaining = new Map();
  for (const path of [...files('content'), ...files(apiDir)]) {
    if (!path.endsWith('.md')) continue;
    const name = posix.basename(path, '.md');
    const slug = path.startsWith(apiDir + '/') ? apiSlug(name) : name;
    if (remaining.has(slug)) throw new Error('Duplicate slug: ' + slug);
    remaining.set(slug, path);
  }
  const ids = new Set();
  for (const section of sections) {
    if (!section.id || ids.has(section.id) || !section.label || !section.chapters?.length) {
      throw new Error(`Invalid section: ${section.id}`);
    }
    ids.add(section.id);
    section.chapters = section.chapters.map((id) => {
      const source = remaining.get(id);
      if (
        !/^[a-z0-9-]+$/.test(id) ||
        id === 'index' ||
        !source ||
        (section.id === 'api') !== source.startsWith(apiDir + '/')
      ) {
        throw new Error(`Invalid, missing or duplicate chapter: ${id}`);
      }
      remaining.delete(id);
      const chapter = readChapter(read(source), source);
      if (id === 'api') chapter.shortTitle = 'Overview';
      return { ...chapter, source, id, section: section.id, href: chapterUrl(id) };
    });
  }
  if (remaining.size) throw new Error(`Missing from navigation.yaml: ${[...remaining.keys()]}`);
  return sections;
}

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => posix.join(file.parentPath.replaceAll('\\', '/'), file.name))
    .sort();
}

function searchEntries(page) {
  const search = [];
  let entry;
  for (const block of page.blocks) {
    // The footer renders related links without a heading.
    if (block.depth === 2 && block.text === 'See also') break;
    if (block.type === 'heading' && (block.depth === 1 || block.id)) {
      entry = {
        title: page.title,
        heading: block.depth === 1 ? '' : block.text.replaceAll('`', ''),
        href: page.href + (block.id ? '#' + block.id : ''),
        text: '',
      };
      search.push(entry);
    } else if (entry && block.type !== 'code' && !block.raw.startsWith(':::')) {
      entry.text += ' ' + block.raw;
    }
  }

  return search;
}

export async function build() {
  const sections = navigation();
  const pages = sections.flatMap((section) => section.chapters);
  const assets = [...files('visual-examples'), ...files('design-system/docs')];
  const hash = createHash('sha256');
  for (const file of assets) hash.update(readFileSync(file));
  for (const page of pages) hash.update(page.href).update(read(page.source));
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
  const search = pages.flatMap(searchEntries);
  const headings = search.map(({ href, heading }) => href + (heading ? '' : '#overview'));
  const legacyRoutes = render('legacy-routes', { routes: redirects(pages), headings });
  // Pre-migration clients fetched raw Markdown from /docs/docs/<path>.
  for (const path of files(packageDocs)) {
    if (path.endsWith('.md'))
      output.set('docs/' + posix.relative(packageDocs, path), readFileSync(path));
  }
  pages.forEach((page, i) => {
    try {
      const section = sections.find((s) => s.id === page.section);
      const article = renderArticle(page, section, render, icon);
      const home = page.id === 'introduction';
      output.set(
        `chapters-v2/${page.id}.html`,
        render('redirect', { target: home ? '../' : '../' + page.href }),
      );
      output.set(
        home ? 'index.html' : page.href,
        render('chapter', {
          ...article,
          legacyRoutes: home ? legacyRoutes : '',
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

  output.set('search.json', JSON.stringify(search));
  // The version makes a rebuild load an edited config instead of the cached module.
  const motion = await import(`../design-system/docs/docs-motion-config.js?v=${version}`);
  output.set('design-system/docs/docs-motion.css', generate(motion.config, motion.options));
  const preview = pages.find((p) => p.id === 'click-hover') ?? pages[0];
  const sidebar = render('sidebar', { sections, page: preview, base: '../../' });
  const samples = marked
    .lexer(read('design-system/docs/code-samples.md'))
    .filter((t) => t.type === 'code');
  const solo = renderCode([samples.pop()], render);
  const tabbed = renderCode(samples, render);
  for (const name of ['docs-styleguide', 'preview-mobile-nav']) {
    output.set(`design-system/docs/${name}.html`, render(name, { sidebar, tabbed, solo }));
  }
  for (const file of assets) {
    if (file.endsWith('.md')) continue;
    const html = file.endsWith('.html');
    output.set(file, html ? read(file).replace(/\?v=\d+/g, `?v=${version}`) : readFileSync(file));
  }

  rmSync('dist', { recursive: true, force: true });
  for (const [path, contents] of output) write(path, contents);
  console.log(`Built ${pages.length} chapters in apps/docs/dist`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
