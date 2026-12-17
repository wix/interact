import { marked, Renderer } from 'marked';
import { parse } from 'yaml';
import ejs from 'ejs';
import { highlights } from './highlights.js';

const escape = ejs.escapeXML;
const chapterHref = (href) => href.replace(/^([\w-]+)\.md(?=#|$)/, '$1.html');
const anchor = / \{#([\w-]+)\}$/;

export function readChapter(source) {
  const front = source.match(/^---\n([\s\S]*?)\n---\n/);
  const { pills = {}, shortTitle } = front ? parse(front[1]) : {};
  const blocks = marked
    .lexer(source.slice(front?.[0].length ?? 0))
    .filter((t) => t.type !== 'space');
  const titles = blocks.filter((t) => t.type === 'heading' && t.depth === 1);
  if (titles.length !== 1) throw new Error('Expected one # title');
  const title = titles[0].text;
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
    return super.link({ ...token, href: chapterHref(token.href) });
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

export function renderCode(tokens, render, release = false) {
  const snippets = tokens.map(snippet);
  return render('code', { snippets, tabs: Boolean(snippets[0].label), release });
}

export function renderArticle(page, section, render, icon) {
  const renderer = new DocsRenderer();
  const parser = new marked.Parser({ renderer });
  function inline(text, plainCode = false) {
    renderer.plainCode = plainCode;
    return parser.parseInline(marked.Lexer.lexInline(text));
  }

  function table({ header, rows }, release, roles = defaultColumns[header.length] ?? []) {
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
        return `<a class="trig" href="${escape(chapterHref(link.href))}"><span class="lk">${icon('link')}</span>${inline(link.text, true)}</a>`;
      }
      return inline(text, role !== 'desc');
    }
    return render('table', { columns, rows: rows.map((row) => row.map(cell)), release });
  }

  const result = { hero: false, related: [], releaseFooter: false };
  const directive = (t) => t?.type === 'paragraph' && t.text.startsWith(':::');
  function demo(open, children) {
    const [, kind, ...ids] = open.text.split(/\s+#?/);
    if (!['banner', 'square-banner', 'hero', 'sticky', 'example'].includes(kind)) {
      throw new Error(`Unknown demo: ${open.text}`);
    }
    const index = children.findIndex(
      (t) =>
        t.type === 'paragraph' &&
        t.tokens.length === 1 &&
        t.tokens[0].type === 'link' &&
        t.tokens[0].href.startsWith('../visual-examples/'),
    );
    const link = children[index]?.tokens[0];
    if (!link?.title) throw new Error(`Expected a demo link with a title in ${open.text}`);
    if (kind === 'hero') {
      result.hero = true;
      ids.unshift('chPreview');
    }
    return render('demo', {
      kind,
      link,
      previewId: ids[0],
      frameId: ids[1],
      before: blocks(children.slice(0, index)),
      after: blocks(children.slice(index + 1)),
    });
  }

  function blocks(tokens) {
    let html = '';
    for (let i = 0; i < tokens.length; i++) {
      let t = tokens[i];
      const release = directive(t) && t.text === '::: release';
      if (release) t = tokens[++i];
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
        result.releaseFooter = release;
        const list = tokens[++i];
        if (list?.type !== 'list' || i !== tokens.length - 1) {
          throw new Error('Expected final list of related links');
        }
        result.related = list.items.map((item) => {
          const [link, extra] = marked.Lexer.lexInline(item.text);
          if (link.type !== 'link' || extra) throw new Error(`Invalid related link: ${item.text}`);
          return { href: chapterHref(link.href), text: link.text };
        });
      } else if (t.type === 'heading') {
        const id = t.text.match(anchor)?.[1];
        html += `<h${t.depth}${id ? ` id="${id}"` : ''}>${inline(t.text.replace(anchor, ''), true)}</h${t.depth}>\n`;
      } else if (t.type === 'paragraph') {
        const lead = tokens[i - 1]?.depth === 1;
        html += `<p class="${lead ? 'lead' : 'body'}">${inline(t.text)}</p>\n`;
      } else if (t.type === 'blockquote' && /^\[!(NOTE|RESULT|WARNING|CRITICAL)\]\n/.test(t.text)) {
        const [label, ...body] = t.text.split('\n');
        html += render('note', { kind: label.slice(2, -1), body: inline(body.join('\n')) });
      } else if (t.type === 'table') {
        html += table(t, release, roles);
      } else if (t.type === 'code') {
        const snippets = [t];
        const tabs = /\s/.test(t.lang);
        while (tabs && tokens[i + 1]?.type === 'code' && /\s/.test(tokens[i + 1].lang)) {
          snippets.push(tokens[++i]);
        }
        html += renderCode(snippets, render, release);
      } else {
        renderer.plainCode = false;
        html += parser.parse([t]);
      }
    }
    return html;
  }
  result.article = blocks(page.blocks);
  return result;
}
