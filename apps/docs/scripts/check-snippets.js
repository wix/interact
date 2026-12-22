import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { navigation } from './build.js';

// Compile each self-contained example as a separate module, using workspace
// sources so a docs-only build does not require prebuilt package declarations.
const options = {
  noEmit: true,
  strict: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  jsx: ts.JsxEmit.ReactJSX,
  baseUrl: resolve('../../packages'),
  paths: {
    '@wix/*': ['*/src/index.ts'],
    '@wix/splittext/plugin': ['splittext/src/plugin/index.ts'],
    '@wix/interact/*': ['interact/src/*/index.ts'],
  },
};
const files = new Map();
const locations = new Map();
for (const { source, blocks } of navigation().flatMap((section) => section.chapters)) {
  const markdown = readFileSync(source, 'utf8').replaceAll('\r\n', '\n');
  let cursor = 0;
  for (const block of blocks) {
    if (
      block.partial ||
      block.type !== 'code' ||
      !/^(typescript|tsx?)\b/.test(block.lang) ||
      !/^\s*import\s/m.test(block.text)
    )
      continue;
    const extension = block.lang.startsWith('tsx') ? 'tsx' : 'ts';
    const offset = markdown.indexOf(block.raw, cursor);
    const line = markdown.slice(0, offset).split('\n').length + 1;
    cursor = offset + block.raw.length;
    const file = resolve(source + '.' + line + '.' + extension);
    locations.set(file, { source, line });
    files.set(file, ts.createSourceFile(file, block.text, options.target, true));
  }
}
const host = ts.createCompilerHost(options);
const read = host.getSourceFile;
host.getSourceFile = (file, ...args) => files.get(file) ?? read(file, ...args);
const program = ts.createProgram([...files.keys()], options, host);
let errors = 0;
for (const file of files.values()) {
  for (const d of [
    ...program.getSyntacticDiagnostics(file),
    ...program.getSemanticDiagnostics(file),
  ]) {
    const { line } = file.getLineAndCharacterOfPosition(d.start);
    const origin = locations.get(file.fileName);
    console.error(
      origin.source + ':' + (origin.line + line),
      ts.flattenDiagnosticMessageText(d.messageText, '\n'),
    );
    errors++;
  }
}
console.log('Checked', files.size, 'TypeScript examples');
if (errors) process.exitCode = 1;
