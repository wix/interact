import Prism from 'prismjs';
import loadLanguages from 'prismjs/components/index.js';

loadLanguages(['bash', 'typescript', 'tsx']);

// The TypeScript grammar omits object keys. They carry most of the meaning
// in Interact configs, so apply Prism's JavaScript property rule here too.
for (const language of ['typescript', 'tsx']) {
  Prism.languages.insertBefore(language, 'operator', {
    'literal-property': Prism.languages.javascript['literal-property'],
    'type-name': /\b[A-Z][a-zA-Z0-9_]*\b/,
  });
}

const palette = {
  comment: 'comment',
  string: 'string',
  'attr-value': 'string',
  'template-string': 'string',
  number: 'number',
  boolean: 'number',
  'class-name': 'type',
  'type-name': 'type',
  builtin: 'type',
  tag: 'type',
  selector: 'type',
  keyword: 'keyword',
  function: 'keyword',
  property: 'keyword',
  'literal-property': 'keyword',
  'attr-name': 'keyword',
};

// Prism and DOM Range both count UTF-16 code units. Keep nested tokens (e.g.
// attributes inside an HTML tag) and inherit the parent's colour for punctuation.
export function highlights(source, language) {
  if (language === 'text') return {};
  const grammar = Prism.languages[language];
  if (!grammar) throw new Error(`Unsupported code language: ${language}`);
  const ranges = {};
  let offset = 0;
  function visit(token, color) {
    if (Array.isArray(token)) {
      for (const child of token) visit(child, color);
    } else if (typeof token === 'string') {
      if (color) (ranges[color] ??= []).push([offset, offset + token.length]);
      offset += token.length;
    } else {
      visit(token.content, palette[token.type] ?? color);
    }
  }
  visit(Prism.tokenize(source, grammar));
  return ranges;
}
