import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import { components, type ComponentDefinition } from '@wix/interact-scenes';
import { createComponentDraft } from '../../store/reducer';
import { esc } from '../../utils/dom';

const SITE = 'https://wix.github.io/interact/';

/** Gallery filters, by the triggers an example's starter uses. */
const CATEGORIES = [
  { id: 'hover', label: 'Hover', triggers: ['hover', 'interest'] },
  { id: 'click', label: 'Click', triggers: ['click', 'activate'] },
  { id: 'view', label: 'View enter', triggers: ['viewEnter'] },
  { id: 'scroll', label: 'Scroll', triggers: ['viewProgress'] },
  { id: 'pointer', label: 'Pointer', triggers: ['pointerMove'] },
] as const;

type CategoryId = (typeof CATEGORIES)[number]['id'];

interface Tile {
  definition: ComponentDefinition;
  categories: CategoryId[];
  live: boolean;
}

function tileFor(definition: ComponentDefinition): Tile {
  const { interactions } = createComponentDraft(definition.id).config;
  const triggers = new Set<string>(interactions.map((i) => i.trigger));
  const categories = CATEGORIES.filter((c) => c.triggers.some((t) => triggers.has(t))).map(
    (c) => c.id,
  );
  return { definition, categories, live: interactions.length > 0 };
}

/**
 * A scene's markup without its `interact-element` wrappers. Keyed wrappers would bind to the
 * running Interact instance, which finds elements by key across the page.
 */
function stillMarkup(html: string): string {
  return html.replace(/<\/?interact-element\b[^>]*>/g, '');
}

const STILL_CSS = /* css */ `
  :host { display: block; position: absolute; inset: 0; overflow: hidden; }
  .canvas {
    container: stage / inline-size;
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    transform-origin: 0 0;
    transform: scale(var(--scale, 0.5));
  }
  .canvas.start { align-items: flex-start; padding-block-start: 40px; }
  .canvas > * { width: 100%; }
`;

const stillSheets = new Map<string, CSSStyleSheet[]>();

function sheetsFor(definition: ComponentDefinition): CSSStyleSheet[] {
  let sheets = stillSheets.get(definition.id);
  if (!sheets) {
    const scene = new CSSStyleSheet();
    scene.replaceSync(definition.css);
    const still = new CSSStyleSheet();
    still.replaceSync(STILL_CSS);
    sheets = [scene, still];
    stillSheets.set(definition.id, sheets);
  }
  return sheets;
}

/**
 * The example gallery: an image-led grid of the library's scenes. Tiles show a still of the
 * scene; Try and Customize open it in the editor, where the one live preview runs.
 */
export class PgGallery extends BaseComponent {
  /** Examples with a working starter lead; the rest keep library order. */
  private readonly tiles = components.map(tileFor).sort((a, b) => Number(b.live) - Number(a.live));
  /** The gallery's scroll offset, kept while it is hidden (display: none loses it). */
  private savedScroll = 0;
  private lastOpener: string | null = null;
  private resizeObserver?: ResizeObserver;

  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: block;
        height: 100%;
        overflow-y: auto;
        background: var(--pg-color-bg-primary);
        color: var(--pg-color-text-primary);
        scrollbar-color: var(--pg-color-border) transparent;
      }
      a { color: inherit; }
      h1, h2, p, ul { margin: 0; padding: 0; }
      [hidden] { display: none !important; }
      .top {
        position: sticky;
        top: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        gap: var(--pg-space-6);
        padding: var(--pg-space-5) clamp(var(--pg-space-5), 4vw, var(--pg-space-10, 40px));
        background: linear-gradient(to bottom, var(--pg-color-bg-primary) 60%, transparent);
      }
      .logo {
        font-size: 14px;
        font-weight: 500;
        letter-spacing: 0.025em;
        text-transform: uppercase;
        text-decoration: none;
      }
      .product {
        color: var(--pg-color-text-muted);
        font-size: 14px;
        font-weight: 300;
        margin-inline-start: calc(-1 * var(--pg-space-3));
      }
      .links { display: flex; gap: var(--pg-space-6); margin-inline-start: auto; }
      .links a { font-size: 14px; font-weight: 300; text-decoration: none; opacity: 0.85; }
      .links a:hover { opacity: 1; text-decoration: underline; text-underline-offset: 4px; }

      main {
        max-width: 1240px;
        margin-inline: auto;
        padding: var(--pg-space-4) clamp(var(--pg-space-5), 4vw, var(--pg-space-10, 40px)) 64px;
      }
      .intro {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        justify-content: space-between;
        gap: var(--pg-space-5);
        margin-block-end: var(--pg-space-8);
      }
      h1 {
        font-size: clamp(30px, 4.4vw, 47px);
        font-weight: 500;
        line-height: 1.1;
        letter-spacing: -0.04em;
      }
      .lead {
        max-width: 52ch;
        margin-block-start: var(--pg-space-3);
        color: var(--pg-color-text-muted);
        font-size: 17px;
        line-height: 1.5;
      }
      .quick { display: flex; flex-wrap: wrap; gap: var(--pg-space-2); }

      .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 34px;
        padding: 0 16px;
        border-radius: var(--pg-radius-pill);
        border: 1px solid var(--pg-color-hairline);
        background: transparent;
        color: var(--pg-color-text-primary);
        font-size: 14px;
        font-weight: 400;
        cursor: pointer;
        transition: background var(--pg-transition-fast), border-color var(--pg-transition-fast);
      }
      .pill:hover { background: var(--pg-color-bg-hover); }
      .pill.primary { background: var(--pg-color-primary); color: var(--pg-color-text-inverse); border-color: transparent; font-weight: 500; }
      .pill.primary:hover { background: var(--pg-color-primary-hover); }
      .pill span { color: var(--pg-color-text-muted); }
      .pill:focus-visible, .filter:focus-visible { outline: 2px solid var(--pg-color-accent); outline-offset: 2px; }

      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: var(--pg-space-2);
        margin-block-end: var(--pg-space-6);
      }
      .filter {
        min-height: 32px;
        padding: 0 14px;
        border-radius: var(--pg-radius-pill);
        border: 1px solid var(--pg-color-hairline);
        background: transparent;
        color: var(--pg-color-text-muted);
        font-family: var(--pg-font-mono);
        font-size: 12px;
        cursor: pointer;
      }
      .filter:hover { color: var(--pg-color-text-primary); }
      .filter[aria-pressed='true'] {
        color: var(--pg-color-accent);
        border-color: var(--pg-color-accent);
        background: var(--pg-color-accent-muted);
      }
      .filter small { opacity: 0.7; margin-inline-start: 4px; }

      .grid {
        list-style: none;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
        gap: var(--pg-space-5);
      }
      .tile {
        display: flex;
        flex-direction: column;
        border-radius: var(--pg-radius-card);
        background: #1c1c1c;
        border: 1px solid #21211f;
        overflow: hidden;
      }
      .frame {
        position: relative;
        aspect-ratio: 16 / 10;
        background:
          radial-gradient(rgb(255 255 255 / 0.07) 1px, transparent 1px) center / 18px 18px,
          #1e1e1e;
        border-block-end: 1px solid #21211f;
      }
      .info {
        display: flex;
        flex-direction: column;
        gap: var(--pg-space-2);
        flex: 1;
        padding: var(--pg-space-5);
      }
      .tag {
        align-self: start;
        font-family: var(--pg-font-mono);
        font-size: 11px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--pg-color-accent);
      }
      .tag.blank { color: var(--pg-color-text-muted); }
      .tags { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--pg-space-2); }
      .tag.edited { color: var(--pg-color-text-secondary); }
      h2 { font-size: 20px; font-weight: 500; letter-spacing: -0.01em; }
      .gesture { color: var(--pg-color-text-muted); font-size: 14px; line-height: 1.5; flex: 1; }
      .actions { display: flex; flex-wrap: wrap; gap: var(--pg-space-2); margin-block-start: var(--pg-space-2); }
      .empty { color: var(--pg-color-text-muted); padding-block: var(--pg-space-8); text-align: center; }

      @media (max-width: 640px) {
        .links { display: none; }
        .top { gap: var(--pg-space-4); }
      }
      @media (pointer: coarse) {
        .pill, .filter { min-height: 44px; }
      }
    `;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('scroll', () => {
      this.savedScroll = this.scrollTop;
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();
  }

  protected render(_state: PlaygroundState): void {
    if (!this.shadowRoot!.querySelector('main')) this.build();
  }

  /** Nothing in the gallery depends on the editing state. */
  protected onStateChange(): void {}

  /** Offers to go back to the example last open in the editor. */
  setResume(componentId: string | null): void {
    const button = this.shadowRoot!.getElementById('resume') as HTMLButtonElement;
    const definition = components.find((c) => c.id === componentId);
    button.hidden = !definition;
    button.dataset.id = definition?.id ?? '';
    button.querySelector('span')!.textContent = definition?.name ?? '';
  }

  /**
   * Marks examples whose draft differs from their starter. Their Try plays the draft, so its
   * label stops naming the starter's effect.
   */
  setEdited(ids: readonly string[]): void {
    for (const { definition, live } of this.tiles) {
      const tile = this.shadowRoot!.querySelector<HTMLElement>(
        `.tile[data-id="${CSS.escape(definition.id)}"]`,
      );
      if (!tile) continue;
      const edited = ids.includes(definition.id);
      tile.querySelector<HTMLElement>('.tag.edited')!.hidden = !edited;
      const tryButton = tile.querySelector<HTMLElement>('[data-act="try"]');
      if (tryButton && live)
        tryButton.textContent = edited ? 'Try your edit' : (definition.tryLabel ?? 'Try it');
    }
  }

  /** Restores the scroll position and returns focus to the control that left the gallery. */
  restore(): void {
    this.scrollTop = this.savedScroll;
    const opener = this.lastOpener
      ? this.shadowRoot!.querySelector<HTMLElement>(this.lastOpener)
      : null;
    (opener ?? this.shadowRoot!.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true });
  }

  private build(): void {
    const counts = new Map<CategoryId, number>();
    for (const tile of this.tiles)
      for (const id of tile.categories) counts.set(id, (counts.get(id) ?? 0) + 1);
    const filters = CATEGORIES.filter((c) => counts.has(c.id));

    this.shadowRoot!.innerHTML = `
      <header class="top">
        <a class="logo" href="${SITE}">● Interact</a>
        <span class="product">Playground</span>
        <nav class="links" aria-label="Interact">
          <a href="${SITE}docs/">Docs</a>
          <a href="${SITE}examples.html">Examples</a>
        </nav>
      </header>
      <main>
        <section class="intro" aria-labelledby="gallery-title">
          <div>
            <h1 id="gallery-title" tabindex="-1">Start from a working example</h1>
            <p class="lead">Try an interaction on a real component, customize it, then copy the
              InteractConfig into your page.</p>
          </div>
          <div class="quick">
            <button class="pill" id="resume" data-act="resume" hidden>Resume <span></span></button>
            <button class="pill" data-act="blank">Start blank</button>
            <button class="pill" data-act="import">Import JSON</button>
          </div>
        </section>
        <div class="filters" role="group" aria-label="Filter examples by trigger">
          <button class="filter" data-filter="all" aria-pressed="true">All<small>${this.tiles.length}</small></button>
          ${filters
            .map(
              (c) =>
                `<button class="filter" data-filter="${c.id}" aria-pressed="false">${c.label}<small>${counts.get(c.id)}</small></button>`,
            )
            .join('')}
        </div>
        <ul class="grid" aria-label="Examples">
          ${this.tiles.map((tile) => this.tileMarkup(tile)).join('')}
        </ul>
        <p class="empty" hidden>No example uses this trigger yet.</p>
      </main>
    `;

    this.mountStills();
    this.shadowRoot!.querySelector('main')!.addEventListener('click', (event) =>
      this.onClick(event),
    );
  }

  private tileMarkup({ definition, categories, live }: Tile): string {
    const id = esc(definition.id);
    const tag = categories.length
      ? `<span class="tag">${categories.map((c) => CATEGORIES.find((x) => x.id === c)!.label).join(' · ')}</span>`
      : '<span class="tag blank">Blank scene</span>';
    const hint = live
      ? (definition.gesture ?? definition.description)
      : `${definition.description}. Opens without interactions, ready for your own.`;
    return `
      <li class="tile" data-id="${id}" data-categories="${categories.join(' ')}">
        <div class="frame" aria-hidden="true"></div>
        <div class="info">
          <div class="tags">${tag}<span class="tag edited" hidden>Edited</span></div>
          <h2 id="tile-${id}">${esc(definition.name)}</h2>
          <p class="gesture">${esc(hint)}</p>
          <div class="actions">
            ${
              live
                ? `<button class="pill primary" id="try-${id}" data-act="try" aria-labelledby="try-${id} tile-${id}">${esc(definition.tryLabel ?? 'Try it')}</button>`
                : ''
            }
            <button class="pill" id="customize-${id}" data-act="customize" aria-labelledby="customize-${id} tile-${id}">Customize</button>
          </div>
        </div>
      </li>`;
  }

  /** Static, inert renders of each scene, laid out at their preview width and scaled to fit. */
  private mountStills(): void {
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) this.fitStill(entry.target as HTMLElement);
    });
    for (const { definition } of this.tiles) {
      const frame = this.shadowRoot!.querySelector<HTMLElement>(
        `.tile[data-id="${CSS.escape(definition.id)}"] .frame`,
      )!;
      const host = document.createElement('div');
      host.inert = true;
      const root = host.attachShadow({ mode: 'open' });
      root.adoptedStyleSheets = sheetsFor(definition);
      const { width = 720, align = 'center' } = definition.thumbnail ?? {};
      root.innerHTML = `<div class="canvas ${align}" style="width:${width}px">${stillMarkup(definition.html)}</div>`;
      root.querySelectorAll('img').forEach((img) => (img.loading = 'lazy'));
      definition.still?.(root.querySelector<HTMLElement>('.canvas')!);
      frame.append(host);
      this.resizeObserver.observe(frame);
    }
  }

  private fitStill(frame: HTMLElement): void {
    const canvas = frame.firstElementChild?.shadowRoot?.querySelector<HTMLElement>('.canvas');
    if (!canvas || !frame.clientWidth) return;
    const scale = frame.clientWidth / parseFloat(canvas.style.width);
    canvas.style.setProperty('--scale', String(scale));
    canvas.style.height = `${frame.clientHeight / scale}px`;
  }

  private onClick(event: Event): void {
    const target = event.target as HTMLElement;
    const filter = target.closest<HTMLElement>('[data-filter]');
    if (filter) {
      this.setFilter(filter.dataset.filter as CategoryId | 'all');
      return;
    }
    const button = target.closest<HTMLElement>('[data-act]');
    if (!button) return;
    const act = button.dataset.act!;
    const tileId = button.closest<HTMLElement>('.tile')?.dataset.id;
    this.lastOpener = tileId
      ? `.tile[data-id="${CSS.escape(tileId)}"] [data-act="${act}"]`
      : `[data-act="${act}"]`;
    if (tileId) {
      this.emit('open-example', { id: tileId, mode: act === 'try' ? 'try' : 'edit' });
    } else if (act === 'resume') {
      this.emit('open-example', { id: button.dataset.id, mode: 'edit' });
    } else {
      this.emit(act === 'blank' ? 'start-blank' : 'import-json', {});
    }
  }

  private emit(type: string, detail: Record<string, unknown>): void {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  private setFilter(filter: CategoryId | 'all'): void {
    const root = this.shadowRoot!;
    root.querySelectorAll<HTMLElement>('[data-filter]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    });
    let shown = 0;
    root.querySelectorAll<HTMLElement>('.tile').forEach((tile) => {
      const match = filter === 'all' || tile.dataset.categories!.split(' ').includes(filter);
      tile.hidden = !match;
      if (match) shown++;
    });
    root.querySelector<HTMLElement>('.empty')!.hidden = shown > 0;
  }
}

customElements.define('pg-gallery', PgGallery);
