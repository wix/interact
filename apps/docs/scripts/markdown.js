import { marked, Renderer } from 'marked';
import { parse } from 'yaml';
import ejs from 'ejs';
import GithubSlugger from 'github-slugger';
import { posix } from 'node:path';
import { apiDir, chapterHref } from './routes.js';
import { highlights } from './highlights.js';

const escape = ejs.escapeXML;

const anchor = / \{#([\w-]+)\}$/;

export function readChapter(source, path = 'chapter.md') {
  const front = source.match(/^---\n([\s\S]*?)\n---\n/);
  const { pills = {}, shortTitle } = front ? parse(front[1]) : {};
  const blocks = marked
    .lexer(source.slice(front?.[0].length ?? 0))
    .filter((t) => t.type !== 'space');
  for (const block of blocks) {
    if (block.type !== 'code') continue;
    block.partial = block.lang?.endsWith(' {partial}');
    if (block.partial) block.lang = block.lang.replace(/ \{partial\}$/, '');
  }
  let depth = 0;
  const slugger = new GithubSlugger();
  // Reserve the breadcrumb and authored IDs before generating heading links.
  slugger.slug('overview');
  for (const [i, block] of blocks.entries()) {
    if (block.type === 'heading') {
      if (block.depth > depth + 1)
        throw new Error(path + ': skipped heading level at ' + block.text);
      depth = block.depth;
      const id = block.text.match(anchor)?.[1];
      if (id) slugger.slug(id);
    }
    if (
      block.type === 'blockquote' &&
      /^\[!/.test(block.text) &&
      !/^\[!(NOTE|RESULT|WARNING|CRITICAL)\]\n/.test(block.text)
    ) {
      throw new Error(path + ': unsupported or empty callout ' + block.text.split('\n')[0]);
    }
    if (block.type === 'code') {
      if (
        /\s/.test(block.lang) &&
        ![blocks[i - 1], blocks[i + 1]].some((t) => t?.type === 'code' && /\s/.test(t.lang))
      ) {
        throw new Error(path + ': a labeled fence must be part of a tab group');
      }
    }
  }
  const titles = blocks.filter((t) => t.type === 'heading' && t.depth === 1);
  if (titles.length !== 1) throw new Error('Expected one # title');
  const title = titles[0].text;
  if (blocks[blocks.indexOf(titles[0]) + 1]?.type !== 'paragraph')
    throw new Error(path + ': expected a lead paragraph');
  for (const t of blocks) {
    if (t.type === 'heading' && t.depth > 1) {
      t.id = t.text.match(anchor)?.[1] ?? slugger.slug(t.text);
      t.text = t.text.replace(anchor, '');
      if (
        path.startsWith(apiDir + '/') &&
        t.depth === 2 &&
        !['Overview', 'Import', 'See Also'].includes(t.text)
      ) {
        pills[t.id] = t.text.replaceAll('`', '');
      }
    }
  }
  return { title, shortTitle: shortTitle ?? title, pills, blocks };
}

class DocsRenderer extends Renderer {
  html({ text }) {
    return escape(text);
  }

  codespan({ text }) {
    if (!this.plainCode) return `<code class="ic">${escape(text)}</code>`;
    const code = escape(text).replace(/(\.|\/|&lt;)(?=\w)|(?<=\w)(?=\()/g, '$&<wbr>');
    return `<code class="t">${code}</code>`;
  }

  link(token) {
    return super.link({ ...token, href: chapterHref(token.href, this.source) });
  }

  strong({ tokens }) {
    return `<b>${this.parser.parseInline(tokens)}</b>`;
  }

  list(token) {
    return super.list(token).replace(/^<(ul|ol)/, '<$1 class="prose-list"');
  }
}

const defaultColumns = {
  2: ['name', 'desc'],
  3: ['name', 'text', 'desc'],
  4: ['name', 'type', 'default', 'desc'],
};

function snippet({ lang = 'text', text }) {
  const [language, ...label] = (lang.trim() || 'text').split(/\s+/);
  return { label: label.join(' '), language, source: text, ranges: highlights(text, language) };
}

export function renderCode(tokens, render) {
  const snippets = tokens.map(snippet);
  return render('code', { snippets, tabs: Boolean(snippets[0].label) });
}

export function renderArticle(page, section, render, icon) {
  const renderer = new DocsRenderer();
  renderer.source = page.source;
  const parser = new marked.Parser({ renderer });
  function inline(text, plainCode = false) {
    renderer.plainCode = plainCode;
    return parser.parseInline(marked.Lexer.lexInline(text));
  }

  let references = 0;
  function table({ header, rows }, roles = defaultColumns[header.length] ?? []) {
    if (
      roles.length &&
      (roles.length !== header.length ||
        roles.some((role) => !['name', 'type', 'default', 'text', 'desc'].includes(role)))
    ) {
      throw new Error(`Invalid column roles: ${roles.join(' ')}`);
    }
    const columns = header.map(({ text }, i) => ({
      html: inline(text),
      label: text.replaceAll('`', ''),
      role: roles[i] === 'text' ? undefined : roles[i],
    }));
    function cell({ text, tokens }, i) {
      const role = columns[i].role;
      if (text === '—') return '<span class="none">—</span>';
      if (text === 'Required' && role === 'default') return '<span class="req">Required</span>';
      if (i === 0 && tokens.length === 1 && tokens[0].type === 'link') {
        const link = tokens[0];
        return `<interact-element data-interact-key="docs-reference[${references++}]"><a class="trig" href="${escape(chapterHref(link.href, page.source))}"><span class="lk">${icon('link')}</span>${inline(link.text, true)}</a></interact-element>`;
      }
      return inline(text, role !== 'desc');
    }
    return render('table', { columns, rows: rows.map((row) => row.map(cell)) });
  }

  const result = { related: [] };
  let hero = false;
  let released = false;
  const directive = (t) => t?.type === 'paragraph' && t.text.startsWith(':::');
  const releases = (t) => directive(t) && t.text === '::: release';
  function demo(open, children) {
    if (!/^::: [a-z-]+(?: #[\w-]+){0,2}$/.test(open.text))
      throw new Error('Invalid demo directive: ' + open.text);
    const [, kind, ...ids] = open.text.split(/\s+#?/);
    if (!['banner', 'square-banner', 'hero', 'sticky', 'example'].includes(kind)) {
      throw new Error(`Unknown demo: ${open.text}`);
    }
    const index = children.findIndex(
      (t) =>
        t.type === 'paragraph' &&
        t.tokens.length === 1 &&
        t.tokens[0].type === 'link' &&
        posix.join(posix.dirname(page.source), t.tokens[0].href).startsWith('visual-examples/'),
    );
    const link = children[index]?.tokens[0];
    if (!link?.title) throw new Error(`Expected a demo link with a title in ${open.text}`);
    const body = children.slice(index + 1);
    let rest = body.length;
    if (kind === 'hero') {
      hero = true;
      ids.unshift('chPreview');
      // The square sticks to the first part and lets go where the second begins.
      const release = body.findIndex(releases);
      if (release >= 0) rest = release;
    }
    return render('demo', {
      kind,
      link: { ...link, href: '../' + posix.join(posix.dirname(page.source), link.href) },
      previewId: ids[0],
      frameId: ids[1],
      before: blocks(children.slice(0, index)),
      after: blocks(body.slice(0, rest)),
      released: blocks(body.slice(rest)),
    });
  }

  function blocks(tokens) {
    let html = '';
    for (let i = 0; i < tokens.length; i++) {
      let t = tokens[i];
      const release = releases(t);
      if (release) {
        released = true;
        t = tokens[++i];
      }
      let roles;
      if (directive(t) && t.text.startsWith('::: columns ')) {
        roles = t.text.split(/\s+/).slice(2);
        t = tokens[++i];
        if (t?.type !== 'table') throw new Error('Expected table after ::: columns');
      }
      const footer = t?.type === 'heading' && t.depth === 2 && t.text === 'See also';
      if (release && !footer && !['table', 'code'].includes(t?.type)) {
        throw new Error('Expected a table, code or See also after ::: release');
      }
      if (directive(t)) {
        const end = tokens.findIndex(
          (token, j) => j > i && directive(token) && token.text === ':::',
        );
        if (end < 0) throw new Error(`Unclosed demo: ${t.text}`);
        html += demo(t, tokens.slice(i + 1, end));
        i = end;
      } else if (t.type === 'heading' && t.depth === 1) {
        html += render('title', { page, section });
      } else if (footer) {
        const list = tokens[++i];
        if (list?.type !== 'list' || i !== tokens.length - 1) {
          throw new Error('Expected final list of related links');
        }
        result.related = list.items.map((item) => {
          const [link, extra] = marked.Lexer.lexInline(item.text);
          if (link.type !== 'link' || extra) throw new Error(`Invalid related link: ${item.text}`);
          return { href: chapterHref(link.href, page.source), text: link.text };
        });
      } else if (t.type === 'heading') {
        const id = t.id;
        html += `<h${t.depth}${id ? ` id="${id}"` : ''}>${inline(t.text, true)}</h${t.depth}>\n`;
      } else if (t.type === 'paragraph') {
        const lead = tokens[i - 1]?.depth === 1;
        html += `<p class="${lead ? 'lead' : 'body'}">${inline(t.text)}</p>\n`;
      } else if (t.type === 'blockquote' && /^\[!(NOTE|RESULT|WARNING|CRITICAL)\]\n/.test(t.text)) {
        const [label, ...body] = t.text.split('\n');
        html += render('note', { kind: label.slice(2, -1), body: inline(body.join('\n')) });
      } else if (t.type === 'table') {
        html += table(t, roles);
      } else if (t.type === 'code') {
        const snippets = [t];
        const tabs = /\s/.test(t.lang);
        while (tabs && tokens[i + 1]?.type === 'code' && /\s/.test(tokens[i + 1].lang)) {
          snippets.push(tokens[++i]);
        }
        html += renderCode(snippets, render);
      } else {
        renderer.plainCode = false;
        html += parser.parse([t]);
      }
    }
    return html;
  }
  result.article = blocks(page.blocks);
  if (hero && !released) throw new Error('Expected ::: release after ::: hero');
  return result;
}
