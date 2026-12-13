# @wix/interact — Website Design System

Extracted from the live site source (`wix/interact` → `apps/website/assets/css/`).
This is the **dark theme** that powers [wix.github.io/interact](https://wix.github.io/interact/)
and its Examples page. Use it to build new documentation pages that match the site 1:1.

- **Token source of truth:** [`tokens.css`](./tokens.css) — copy-paste ready CSS custom properties.
- **Visual reference:** [`styleguide.html`](./styleguide.html) — open in a browser to see every token rendered.

---

## 1. Foundations

### Brand identity
- **Aesthetic:** dark, near-black canvas (`#111`), thin Inter type, monospace accents, hairline 1px borders, large pill/rounded-rect radii (24px), warm gold accent against cool grays.
- **Logo lockup:** `● Interact` — a filled bullet + uppercase wordmark, 14px / weight 500 / `letter-spacing: 0.025em`.
- **Motion-forward:** entrances animate in (FloatIn / FadeIn) with `cubic-bezier(0.22, 1, 0.36, 1)`.

### Color

#### Semantic (dark theme — use these in components)
| Token | HSL | Hex | Use |
|---|---|---|---|
| `--bg-primary` | — | `#111111` | Page background |
| `--bg-secondary` | `hsl(0 0% 3.92%)` | `#0A0A0A` | Code editor surfaces |
| `--bg-tertiary` | `hsl(0 0% 10.2%)` | `#1A1A1A` | Inputs, raised chips |
| `--bg-card` | — | `#1F1F1F` | Example card fill |
| `--bg-card-black` | — | `#000000` | Media/preview card fill |
| `--border-color` | `hsl(0 0% 20%)` | `#333333` | Hairline 1px borders |
| `--text-primary` | `hsl(0 0% 89.8%)` | `#E5E5E5` | Body text |
| `--text-secondary` | `hsl(0 0% 60%)` | `#999999` | Secondary text, labels |
| `--text-muted` | `hsl(0 0% 40%)` | `#666666` | Hints, line numbers |

#### Accents
| Token | HSL | Hex | Use | Visibility on the live site |
|---|---|---|---|---|
| `--accent-gold` | `hsl(41 100% 75.5%)` | `#FFD782` | **Primary accent** — links, code highlights, active states, slider thumbs | **Heavily used / visible** |
| `--accent-gold-deep` | — | `#937B4D` | Hero title accent (muted gold) | **Visible** (hero title span) |
| `--accent-purple` | `hsl(277 22% 64%)` | `#A88FB7` | Reserved decorative | Barely visible — only in `.preview-carousel .preview-shape` placeholder gradient (covered once the example iframe loads). A similar purple glow on `.example-card-inner` is a hardcoded `rgba(168,143,184,.1)`, not this token. |
| `--accent-blue` | `hsl(221 100% 75.5%)` | `#82AAFF` | Reserved decorative | Same as purple — placeholder-only; card glow uses hardcoded `rgba(130,170,255,.1)`. |
| `--accent-green` | `hsl(84 67% 73%)` | `#C3E88C` | Reserved | **Declared but unused** — never referenced via `var()` anywhere in the site. |

> Note: the raw palette tokens `--color-accent-*` use slightly different lightness than the semantic ones — `--color-accent-gold` `hsl(41 100% 75%)` = `#FFD780`, and `--color-accent-blue` `hsl(221 100% 75%)` = `#80A8FF`.

> ⚠️ **Purple / blue / green are declared design tokens, not part of the *visible* palette.** The site's visible accent is essentially gold (+ deep gold). Treat purple/blue/green as an available-but-latent palette: safe to use deliberately for a new page, but they're not what gives the current site its look.

#### Neutral ramp (cool / blue-tinted) — for light contexts & utilities
| Token | HSL | Hex |
|---|---|---|
| `--color-white` | `hsl(0 0% 100%)` | `#FFFFFF` |
| `--color-gray-50` | `hsl(210 20% 98%)` | `#F9FAFB` |
| `--color-gray-100` | `hsl(220 14% 96%)` | `#F3F4F6` |
| `--color-gray-200` | `hsl(220 13% 91%)` | `#E5E7EB` |
| `--color-gray-300` | `hsl(216 12% 84%)` | `#D1D5DB` |
| `--color-gray-400` | `hsl(218 11% 65%)` | `#9CA3AF` |
| `--color-gray-500` | `hsl(220 9% 46%)` | `#6B7280` |
| `--color-gray-600` | `hsl(215 14% 34%)` | `#4B5563` |
| `--color-gray-800` | `hsl(217 19% 17%)` | `#232934` |
| `--color-apple-gray` | — | `#86868B` |
| `--color-off-black` | — | `#111111` |

---

### Typography

**Families**
- `--font-sans` → **Inter**, `system-ui`, sans-serif — all UI & prose. Weights 200/300/400/500/600/700.
- `--font-mono` → **JetBrains Mono**, monospace — code, category labels, metadata, hints. Weights 100/200/300/400/500/700.
- `--font-helvetica` → `'Helvetica Neue', Helvetica, Arial, sans-serif` — fallback/legacy.

> Inter is loaded **thin**: the site leans on weight **200–300** for headings and body, which is core to the look. Don't default to 400/600 for display text.

**Type scale**
| Token | rem | px |
|---|---|---|
| `--fs-xs` | 0.75 | 12 |
| `--fs-sm` | 0.875 | 14 |
| `--fs-base` | 1 | 16 |
| `--fs-lg` | 1.125 | 18 |
| `--fs-xl` | 1.25 | 20 |
| `--fs-2xl` | 1.5 | 24 |
| `--fs-3xl` | 1.875 | 30 |
| `--fs-4xl` | 2.25 | 36 |
| `--fs-5xl` | 3 | 48 |
| `--fs-6xl` | 3.75 | 60 |
| `--fs-8xl` / `--fs-giant` | 6 | 96 |
| `--fs-mega` | 11 | 176 |

**Line heights:** body `1.7`, prose/descriptions `1.6`, display `--lh-giant: 1`, hero `--lh-mega: 0.9`.

**Letter spacing:** `--tracking-tighter -0.04em` (display titles) · `--tracking-tight -0.025em` · `--tracking-wide 0.025em` (logo, nav) · `--tracking-widest 0.1em`.

**Applied text styles (from the live Examples page)**
| Style | Font / weight / size / spacing |
|---|---|
| Hero title | Inter 200, 60px, `-0.04em`, line-height 1.1, `#fff` (accent span `#937b4d`) |
| Hero description | Inter 200, 16px, line-height 1.6, max-width 400px |
| Category title (H2) | Inter 400, 32px, `#fff` (24px on mobile) |
| Category description | Inter 200, 16px, line-height 1.6, opacity 0.8 |
| Modal title | Inter 300, 22px |
| Example label | Inter 200, 16px, hover → gold |
| Category list item | JetBrains Mono 100, 13px, gold @ 50% opacity; active → white, `scale(1.25)` |
| Docs link / metadata | JetBrains Mono 100, 14px, gold |
| Source code | JetBrains Mono 100, 11px (13px in editor), line-height 1.5 |
| Nav link | Inter 300, 14px |
| Nav logo / CTA | Inter 500, 14px |

---

### Spacing

8px-based rem scale: `--space-1`…`--space-40` = 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128, 160 px.

Observed usage: nav padding `--space-6` (24px), desktop nav/footer inline padding `--space-12` (48px), footer block padding `--space-12`, card gaps 24–32px, section vertical padding 124px top / 208px bottom.

### Radius
`--radius-sm` 4 · `-md` 6 · `-lg` 8 · `-xl` 12 · `-2xl` 16 · **`-3xl` 24 (primary card/container)** · `-full` 9999 (pills, dots).
Note: large containers and the sidebar use literal `36px` radius; cards use `24px`.

### Elevation / shadows
- `--shadow-sm` `0 1px 2px rgb(0 0 0 / 0.05)`
- `--shadow-lg` `0 10px 15px -3px rgb(0 0 0 / 0.1)`
- Card hover lift: `transform: translateY(-4px)` + `box-shadow: 0 12px 20px rgba(145,145,145,0.05)`

### Motion
- Base transitions: `--transition-colors|opacity|transform|all` all **200ms**.
- Signature entrance easing `--ease-out-expo` `cubic-bezier(0.22, 1, 0.36, 1)` (durations 300–700ms).
- Modal easing `--ease-out-soft` `cubic-bezier(0.16, 1, 0.3, 1)`.
- Entrances on the page itself use `@wix/interact`: `FloatIn` (left/bottom) + `FadeIn`, durations 500–700ms, delays 150–200ms.
- Respect `prefers-reduced-motion: reduce` — decorative animations are disabled under it.

---

## 2. Components (as built on the site)

### Nav (`.site-nav`)
Fixed, full-width, `z-index: 50`, padding `--space-6` (inline `--space-12` ≥768px). Background `linear-gradient(to bottom, #111, transparent)`. Space-between: logo left, `.nav-actions` (links + CTA) right, gap `--space-10`.
- `.nav-logo` — Inter 500, 14px, uppercase, `tracking-wide`, white.
- `.nav-link` — Inter 300, 14px, white, hover `opacity:.7`, active `opacity:.8`. **Hidden below 768px.**
- `.nav-cta` — Inter 500, 14px, white pill (`radius-full`), padding `--space-2 --space-6`, dark text; hover inverts to black bg / white text / white border.

### Footer (`.site-footer`)
Flex space-between, align-end, padding `--space-12 --space-6` (inline `--space-12` ≥768px), `border-top: 1px solid --color-gray-800`. On the examples page it's fixed and slides up (`translateY(100%)` → `0`) with `.visible`.
- `.footer-brand h2` — `--fs-lg`, weight 500, uppercase. `p` — `--fs-sm`, gray-400.
- `.footer-link` — `--fs-lg`, weight 300, white; hover gray-500.

### Cards
- **`.example-card`** — `background:#000`, 1px border, **radius 24px**, `aspect-ratio:16/10`, overflow hidden, cursor pointer. Hover: `translateY(-4px)` + soft glow. Inner has a subtle dual radial-gradient (purple/blue @ 10%).
- **`.source-code-card`** — bordered, radius 24px, mono 11px, top/bottom fade gradients (48px) masking scroll. Syntax highlight classes: `.hl-t` gold (tags), `.hl-a` `#ffe9b3` (attrs), `.hl-s` `#ffc865` (strings), `.hl-c` `#807055` italic (comments).
- **`.slider-panel-card`** — bordered control panel, mono labels, range inputs are 1px tracks with 12px round **gold** thumbs.
- Cards lift on hover; `.example-label` below turns gold on hover.

### Grids
- `.examples-grid` — `repeat(2, 1fr)`, gap 32px. `.compact` → `repeat(5, 1fr)`, gap 24px.
- `.gallery-top-row` — `grid-template-columns: 2fr 1fr`, aspect 21/10, gap 32px.
- Mobile (≤768px): all grids collapse to 1 column (compact → 2).

### Buttons / controls
- `.nav-cta` — primary pill (see Nav).
- `.modal-btn` — 36px circle, `--text-primary` bg, `--bg-primary` icon; hover → dark bg + gold icon + border. Close button rotates 90°.
- `.code-reset-btn` — small pill, 1px border, `--text-secondary`; hover inverts to white bg / dark text.
- `.expand-btn` — 32px circle, `rgba(0,0,0,.55)` + `backdrop-filter: blur(8px)`, appears on card hover.

### Modal (`.modal-overlay` / `.modal-container`)
Full-screen overlay, `rgba(0,0,0,.85)` + `blur(12px)`. Container `90vw × 88vh`, max 1400px, 1.5px border, **radius 36px**. Wrapper scales/fades in with `--ease-out-soft`.

### Sidebar + connectors (examples page chrome)
- `.sidebar` — fixed left, `148×183px`, 1px border, **radius 36px**, vertical scroll-snap category list with top/bottom fade masks; scrollbars hidden.
- `.connector` — 1px line with 6px dot endcaps (`--border-color`) linking sidebar → content. Hidden ≤1200px.
- `.content-container` — fixed pane, 1px border, radius `36px 36px 0 0`, fade masks top/bottom.

---

## 3. Layout & responsive

- **Page:** `background: var(--bg-primary)`, `color: var(--text-primary)`, `font-family: var(--font-sans)`, body `line-height: 1.7`, `overflow-x: hidden`.
- **Nav offset:** content starts at `padding-top: 88px` (70px mobile).
- **Breakpoints:** `768px` (mobile ↔ desktop; nav links appear, padding grows) and `1200px` (sidebar/connector hide).
- `interact-element { display: contents }` — the custom element is layout-transparent.
- `html { scroll-behavior: smooth }`.

### Boilerplate `<head>` for a matching page
```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@200;300;400;500;600;700&family=JetBrains+Mono:wght@100;200;300;400;500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="design-system/tokens.css">
```

---

## 4. How to reuse this
1. Include `tokens.css` first, then your component styles that reference the `--*` variables.
2. Default everything to the **dark theme** semantic tokens; reach for the raw palette only for special/light surfaces.
3. Keep display type **thin** (Inter 200–300) and accents **monospace gold**.
4. Use **24px** radius for cards, **36px** for large containers/panels, **pill** for buttons/chips.
5. Animate entrances with `@wix/interact` (FloatIn/FadeIn, `cubic-bezier(0.22,1,0.36,1)`), and always honor `prefers-reduced-motion`.
