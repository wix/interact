# Design Reference — anime.js Documentation (inspiration only)

> **Context, not a dependency.** This project uses **@wix/interact** only — *not* anime.js.
> The anime.js docs site is a **visual/UX reference** the designer likes. Source: https://animejs.com/documentation/

## What the designer likes about it
- Overall **design** and **layout**.
- The **left sidebar navigation** component — specifically the **animated thumbnails** on it.

## What the reference is (confirmed)
- **Two-column layout:** persistent **left sidebar** nav + main content area; top header with logo, **version selector**, and search.
- **Sidebar IA:** hierarchical, grouped by category (Getting Started → Core Concepts → Advanced → Extensions → Reference), each group with nested items.
- **Content area:** clear heading hierarchy, monospace for code/params, generous whitespace, "Next" page navigation at the foot.
- **Aesthetic:** dark, developer-focused, monospace-accented, grid-driven — closely compatible with Interact's existing dark + JetBrains Mono language, so it maps cleanly onto our `tokens.css`.

## ⚠️ The key element is not yet captured
The **animated thumbnails on the left sidebar** are canvas/JS-driven and can't be read from the page HTML (WebFetch strips them). **Before designing this, get a screenshot or short screen-recording from the designer** so we replicate the real look/behavior. Open questions to resolve at design time:
- What does each thumbnail show (a looping demo of that section's effect? an icon that animates?)
- Trigger: hover / always-looping / on view-enter? (TBD — the designer hasn't decided)
- Size, position relative to the label, and active/hover states.

## Translation notes (for later)
- Rebuild any thumbnail animation with **@wix/interact** triggers (likely `hover`/`interest` or `viewProgress`), not anime.js.
- Reuse Interact site tokens: dark canvas `#111`, thin Inter, JetBrains Mono labels, gold accent, 24/36px radii, `cubic-bezier(0.22,1,0.36,1)` easing.
- Honor `prefers-reduced-motion`.
