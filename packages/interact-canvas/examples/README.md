# Interact Canvas examples

Three pages built with `@wix/interact` and `@wix/interact-canvas`, served by one Vite app.

| Page                         | Path        | Shows                                                                    |
| ---------------------------- | ----------- | ------------------------------------------------------------------------ |
| Lumen Valley                 | `/journey/` | A scroll journey through one three.js scene, with holds at five stations |
| Interact Canvas landing page | `/landing/` | kampos and three.js scenes on every trigger, plus a live context rack    |
| kampos showcase              | `/kampos/`  | The first kampos scenes and the context manager's state                  |

## Run

From the repository root:

```bash
nvm use
yarn install
yarn workspace @wix/interact-canvas examples
```

Then open http://localhost:5180.

The pages import `@wix/interact`, `@wix/motion` and `@wix/motion-presets` from source, so the
packages don't need to be built first.

To build static pages into `examples/dist` and serve them:

```bash
yarn workspace @wix/interact-canvas examples:build
yarn workspace @wix/interact-canvas examples:preview
```

## Libraries and media

kampos and three.js aren't dependencies of this package. The pages load them from jsdelivr at
pinned versions (`kampos@0.16.0`, `three@0.160.0`). The demo videos load from the kampos
repository at a pinned commit. All of this needs network access the first time a page loads.

To use local copies instead, set any of these when running the commands above:

| Variable          | Value                                           |
| ----------------- | ----------------------------------------------- |
| `KAMPOS_PATH`     | A kampos checkout (or its `index.js`)           |
| `THREE_PATH`      | A three.js module build (`three.module.min.js`) |
| `VITE_MEDIA_BASE` | A URL or path prefix that serves the videos     |

## Single-file builds

`node examples/build-artifact.mjs <journey|landing|kampos>` builds one page into
`examples/<page>/dist` as an HTML fragment plus `page.js` and its videos, for hosts that wrap the
page in their own document. Media is copied next to the page, from `KAMPOS_PATH/demo` when set or
downloaded from the kampos repository otherwise.

## Notes

`../docs/pain-points.md` lists the problems met while building these pages, as
input for the package's docs and skills.
