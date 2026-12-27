// Generates skills/interactor from skills/wow-motion.
//
// The skill was renamed to `wow-motion`. `interactor` stays as a full copy so that people who
// installed it under the old name keep getting updates. Edit skills/wow-motion only, then run
// `yarn sync:skills`. To retire the old name, delete skills/interactor, this script and its
// `sync:skills` / `check:skills` entries.
//
// Usage: node scripts/sync-interactor-skill.mjs [--check]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = join(ROOT, 'skills/wow-motion');
const TARGET = join(ROOT, 'skills/interactor');

const REPLACEMENTS = [
  ['name: wow-motion\n', 'name: interactor\n'],
  [
    'Do NOT use for other animation libraries.',
    'Do NOT use for other animation libraries. Old name of the wow-motion skill: if wow-motion is also installed, use wow-motion instead.',
  ],
  [
    '# Wow Motion — build interactions with @wix/interact\n',
    `# Interactor (now Wow Motion) — build interactions with @wix/interact

<!-- Generated from skills/wow-motion by scripts/sync-interactor-skill.mjs. Do not edit. -->

> \`interactor\` is the old name of the \`wow-motion\` skill. This copy still works, but it will be
> removed in a future release. To switch, run
> \`npx skills add wix/interact --skill wow-motion\`, then \`npx skills remove interactor\`.
`,
  ],
];

function listFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .sort();
}

function toInteractor(skill) {
  return REPLACEMENTS.reduce((text, [from, to]) => {
    if (text.split(from).length !== 2) {
      throw new Error(`Expected exactly one match in skills/wow-motion/SKILL.md for: ${from}`);
    }
    return text.replace(from, () => to);
  }, skill);
}

// Evals only test the skill during development, so they are not duplicated.
const expected = new Map(
  listFiles(SOURCE)
    .filter((file) => !file.startsWith('evals'))
    .map((file) => {
      const content = readFileSync(join(SOURCE, file));
      return [
        file,
        file === 'SKILL.md' ? Buffer.from(toInteractor(content.toString('utf8'))) : content,
      ];
    }),
);

if (process.argv.includes('--check')) {
  const actual = listFiles(TARGET);
  const stale = [
    ...[...expected.keys()].filter(
      (file) =>
        !actual.includes(file) || !readFileSync(join(TARGET, file)).equals(expected.get(file)),
    ),
    ...actual.filter((file) => !expected.has(file)),
  ];
  if (stale.length > 0) {
    console.error(
      `skills/interactor is out of sync with skills/wow-motion:\n${stale.map((file) => `  ${file}`).join('\n')}\nEdit skills/wow-motion only, then run: yarn sync:skills`,
    );
    process.exit(1);
  }
  console.log('skills/interactor is in sync with skills/wow-motion.');
} else {
  rmSync(TARGET, { recursive: true, force: true });
  for (const [file, content] of expected) {
    mkdirSync(dirname(join(TARGET, file)), { recursive: true });
    writeFileSync(join(TARGET, file), content);
  }
  console.log(`Wrote ${expected.size} files to skills/interactor.`);
}
