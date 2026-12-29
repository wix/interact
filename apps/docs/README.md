# @wix/interact documentation

Run from the repository root with the repository's Node version and Yarn dependencies installed.

```sh
nvm use
yarn build        # once, and after package changes: the docs build imports @wix/interact's output
yarn dev:docs     # build, serve on http://localhost:4173 and rebuild on edits
yarn build:docs   # generate apps/docs/dist/
yarn test:docs    # rebuild and check the generated site
```

Reload the browser after an edit. Use HTTP so the example Code panel can fetch its source
and embedded demos can read the host page width. To preview the shared components, open
[the style guide](http://localhost:4173/design-system/docs/docs-styleguide.html).

## Where to edit

- [Getting started](content/getting-started/) and [guides](content/guides/) own the learning path and live demos.
- [Package API reference](../../packages/interact/docs/api/) owns signatures, defaults and method details. The build reads these files directly. Link to them from guides using relative Markdown paths. Avoid copying reference tables into tutorials.
- The package also ships additional patterns and examples for offline readers. The site keeps serving the package Markdown at `/interact/docs/docs/` for existing consumers.

## Add a chapter

1. Create `content/guides/<slug>.md` or `content/getting-started/<slug>.md`. Use one plain-text `# Title` and a lead paragraph.
2. Add the slug to the appropriate section in [navigation.yaml](navigation.yaml). Section and
   chapter order determine both menus, breadcrumbs, previous and next links, and the entry page.
   Each section's `icon` names a file in `templates/icons/`.
3. Link to other chapters with relative Markdown links. Use stable heading IDs for fragments.
   The build turns `../getting-started/installation.md#install` into `installation.html#install`.
4. Run `yarn test:docs`. The build rejects duplicate, missing, and unlisted chapters.

The filename determines the URL, independent of the guide directory. The API index is `api.html` and other reference files use `api-<filename>.html`. List these slugs under API Reference in the same navigation file. Package headings get GitHub-style IDs automatically.

The optional YAML front matter supplies a compact menu and breadcrumb title, and an ordered
map of heading IDs to navigation pill labels. The template adds the Overview pill. End with
a `## See also` list of links to populate the footer.

````md
---
shortTitle: Getting ready
pills:
  setup: Setup
---

# Getting ready to animate

Install the package and pick an entry point.

## Set up your project {#setup}

```bash
npm install @wix/interact
```

## See also

- [Installation](installation.md#install)
````

## Checks for authors

The build lints headings, callouts, code tabs, demo directives and navigation. Use consecutive heading levels, one title followed by a lead paragraph, and one of the callouts below. `yarn test:docs` also validates the search index, internal links, legacy routes and highlighted source.

TypeScript and TSX examples with an import are compiled as independent modules against workspace source. Include imports in runnable examples. If an example depends on setup from another block or file, append `{partial}` to its fence info, for example `ts Config {partial}`. The marker is hidden in the published code tabs.

## Snippets and callouts

A fenced block with just a language is a standalone snippet. Adjacent fences with a label
after the language form tabs. Labels can contain spaces. Use `text` for an uncoloured block.

````md
```ts Config
const config = { interactions: [] };
```

```html Markup
<interact-element data-interact-key="hero"></interact-element>
```

> [!RESULT]
> The hero is ready to bind.
````

Use `[!NOTE]` and `[!RESULT]` for short paragraphs, or `[!WARNING]` and `[!CRITICAL]` for cards.
Use backticks for inline code. Tables use Markdown pipes. Escape a literal pipe as `\|` even
inside a table's code spans. Two columns default to name and description, three add a middle
text column, and four default to name, type, default and description. For other combinations,
put a line like `::: columns name name desc` above the table, separated by a blank line.
The template generates mobile labels from the column headings.

## Live demos

A demo block contains a Markdown link to a standalone page in [visual-examples/](visual-examples/).
The link text names the full-screen dialog and its quoted title describes the iframe. Encode
spaces in file paths as `%20`. Keep blank lines around the block markers and link.

Use Interact for the whole example, including ambient loops, replay and control feedback.
Prefer named effects, keyframes and state transitions. For procedural artwork, use the progress
provided to `customEffect` rather than starting another animation loop. Keep teardown scoped to
the instance that owns the effect so changing a mode cannot stop the other interactions.

The demos share [mode-link feedback](visual-examples/vx-tags.js) and
[scroll controls](visual-examples/vx-scroll.js). The chapter UI binds through
[docs-motion.js](design-system/docs/docs-motion.js). The page's own `<interact-element>`s use
[docs-motion-config.js](design-system/docs/docs-motion-config.js), whose CSS the build generates into
`docs-motion.css`. Scripts mount the configs they build from their own elements. Navigation and
controls still work without the CDN.

```md
::: banner

[HOVER](../../visual-examples/hover-modes.html "The four hover trigger types on one object")

:::
```

- `banner` and `square-banner` place a static example above the title.
- `hero` wraps the title and opening content in the shared shrinking, sticky header.
  Mark its release point with `::: release` on its own line above a table, code group,
  or `## See also`. See [Config object](content/guides/config-object.md).
- `example` pairs a demo with the following code. `sticky` holds a demo beside a section.
  Put prose before the link to show it above the demo on phones, as in [viewProgress](content/guides/viewprogress.md).

## How the site is built

- [scripts/build.js](scripts/build.js) reads the hierarchy and compiles the [EJS templates](templates/).
  [scripts/markdown.js](scripts/markdown.js) uses Marked for chapter content.
- [scripts/highlights.js](scripts/highlights.js) uses Prism at build time. The [code template](templates/code.ejs)
  emits escaped source as one text node and token offsets as data. [docs-highlights.js](design-system/docs/docs-highlights.js)
  registers ranges with the CSS Custom Highlight API. The `::highlight()` rules in
  [docs-chapter.css](design-system/docs/docs-chapter.css) set colours. Browsers without the API show plain code.
- [design-system/docs/](design-system/docs/) holds the shared styles, navigation, header behaviour,
  touch scrolling and example controls. [The design guide](design-system/docs/DOCS-DESIGN-SYSTEM.md)
  describes the layout. The build generates one cache version from the assets and applies it to
  chapter resources, iframe URLs and the shared resources inside the examples.
- GitHub Pages publishes `dist/` under `/interact/docs/`. The root renders Introduction directly. Other chapters use `<slug>.html`.
  Existing `chapters-v2/<slug>.html` URLs redirect to the new pages. [Route mappings](scripts/routes.js) resolve old hash links.
  Search loads `search.json` on demand. Open it with the Search button or Ctrl/⌘ + K. Generated files are ignored by Git.

## What it fetches at runtime

1. **Google Fonts** — Geist, Inter, JetBrains Mono.
2. **esm.sh** — the published packages, pinned in every example: `@wix/interact@2.9.0` and
   `@wix/motion-presets@1.1.1`. Examples run the published packages, not the workspace build, so bump
   the pins when a release changes behaviour the docs describe. (`html-integration.md` *shows*
   `@wix/interact@2` in a code sample — that's teaching material, not an import.)
3. **cdnjs** — CodeMirror, loaded lazily the first time someone opens a Code panel.

## Rules and checks

`.claude/skills/visual-example-design/` is worth reading before changing an example. `SKILL.md` is
the index; the `references/` files cover units and colour (`design.md`), timing (`motion.md`), wiring
the library (`interact.md`), embedding in a chapter (`chapter.md`), and what each example is meant to
teach (`brief.md`).

Two scripts verify the things you cannot check by eye. `yarn test:docs` runs the first.
`vx-verify.mjs` drives a real headless browser and needs **Node 22+ and Chrome installed**.
After building, run them from this folder:

```bash
node scripts/vx-headers.mjs                                               # every chapter header is one of the two shared variations
node .claude/skills/visual-example-design/assets/vx-verify.mjs <file>     # one example: geometry, centring, motion
```

## Gotchas

- **Two paths contain spaces** — `visual-examples/combo what is trigger.html` and the
  `visual-examples/click example/` folder. Links to them are URL-encoded
  (`combo%20what%20is%20trigger.html`). Harmless in a browser, trips naive scripts.
- **Keep breakpoint values in sync.** A media query
  can't be read from JS, so there is no way around it; each is commented where it lives:
  - the one-column breakpoint — `1279` in `docs-chapter.css` **and** the `two-column` condition in
    `docs-motion-config.js`;
  - the examples' mobile switch — `820` in `visual-examples/vx-host.js`.
- **Breakpoints are measured, not chosen.** 1280 (two columns → one) and 720 (the one-column reading
  measure) come from content floors that were measured; the same is true of the table-stacking
  widths. Don't nudge them without re-measuring.
- **Prettier skips the chapter Markdown** to preserve code whitespace and directive boundaries.
- **`DOCS-TODO-BACKLOG.txt`** is the list of what is deliberately unfinished: the live examples for
  [The final result](content/getting-started/final-result.md) and [scrollState](content/guides/scrollstate.md).
