import { pathKey, type ConfigPath } from './paths';

export interface TextRange {
  start: number;
  end: number;
}

export interface FormattedJson {
  /** The same text `JSON.stringify(value, null, 2)` writes. */
  text: string;
  /**
   * Where each value sits in `text`, by `pathKey()`. For an object member the range starts at
   * its `"name"`, so a highlight covers the whole line a reader looks for.
   */
  ranges: Map<string, TextRange>;
}

/** Pretty-prints JSON and records where every member and item landed. */
export function formatJson(value: unknown): FormattedJson {
  const ranges = new Map<string, TextRange>();
  let text = '';

  const write = (node: unknown, path: ConfigPath, indent: string, start: number) => {
    if (Array.isArray(node)) {
      if (!node.length) text += '[]';
      else {
        text += '[\n';
        const inner = `${indent}  `;
        node.forEach((item, i) => {
          text += inner;
          write(item === undefined ? null : item, [...path, i], inner, text.length);
          text += i < node.length - 1 ? ',\n' : '\n';
        });
        text += `${indent}]`;
      }
    } else if (node !== null && typeof node === 'object') {
      const entries = Object.entries(node).filter(([, v]) => v !== undefined);
      if (!entries.length) text += '{}';
      else {
        text += '{\n';
        const inner = `${indent}  `;
        entries.forEach(([name, item], i) => {
          text += inner;
          const memberStart = text.length;
          text += `${JSON.stringify(name)}: `;
          write(item, [...path, name], inner, memberStart);
          text += i < entries.length - 1 ? ',\n' : '\n';
        });
        text += `${indent}}`;
      }
    } else {
      text += JSON.stringify(node) ?? 'null';
    }
    ranges.set(pathKey(path), { start, end: text.length });
  };

  write(value, [], '', 0);
  return { text, ranges };
}

export type JsonTokenKind = 'key' | 'string' | 'number' | 'literal' | 'punctuation';

export interface JsonToken extends TextRange {
  kind: JsonTokenKind;
}

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/;

/** Splits JSON text into coloured tokens. Adapted from the playground's JSON panel. */
export function tokenizeJson(text: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (/\s/.test(char)) {
      i += 1;
    } else if ('{}[]:,'.includes(char)) {
      tokens.push({ kind: 'punctuation', start: i, end: i + 1 });
      i += 1;
    } else if (char === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
      end = Math.min(end + 1, text.length);
      const after = /^\s*:/.test(text.slice(end));
      tokens.push({ kind: after ? 'key' : 'string', start: i, end });
      i = end;
    } else {
      const number = NUMBER.exec(text.slice(i));
      const literal = /^(true|false|null)\b/.exec(text.slice(i));
      const match = number ?? literal;
      if (match) {
        tokens.push({ kind: number ? 'number' : 'literal', start: i, end: i + match[0].length });
        i += match[0].length;
      } else {
        i += 1;
      }
    }
  }
  return tokens;
}
