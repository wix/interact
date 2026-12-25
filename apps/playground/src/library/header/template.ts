import type { ComponentDefinition } from '../types';
import { media, photos } from '../media';
import css from './header.css?inline';

const panelLinks = {
  isList: true,
  parentKey: 'header-panel',
  listContainer: '.header-panel-links',
  listItemSelector: '.header-panel-link',
};

const SHOP = [
  ['Shells', '9 pieces'],
  ['Stone', '7 pieces'],
  ['Driftwood', '4 pieces'],
  ['Prints', '3 editions'],
  ['Gift cards', 'From €25'],
];

/**
 * Keeps the Menu button's `aria-expanded`, the panel's state and Escape in step. Works with any
 * config, including none: Interact only adds motion. Interact's keyboard handling prevents the
 * default of Space on the button, which also stops its click, so Space toggles here instead.
 */
function setupDisclosure(root: HTMLElement): () => void {
  const button = root.querySelector<HTMLButtonElement>('.header-menu');
  const panel = root.querySelector<HTMLElement>('.header-panel');
  if (!button || !panel) return () => {};
  const controller = new AbortController();
  const { signal } = controller;

  const setOpen = (open: boolean) => {
    button.setAttribute('aria-expanded', String(open));
    panel.toggleAttribute('data-open', open);
    panel.inert = !open;
  };
  const isOpen = () => button.getAttribute('aria-expanded') === 'true';

  setOpen(false);
  button.addEventListener('click', () => setOpen(!isOpen()), { signal });
  // Bubbles here after Interact's own listener on the button has run.
  root.addEventListener(
    'keydown',
    (event) => {
      if (event.target === button && event.code === 'Space' && event.defaultPrevented) {
        setOpen(!isOpen());
      } else if (event.key === 'Escape' && isOpen()) {
        // Interact ignores clicks without a click count (it handles the keyboard itself), so
        // this one carries one: it closes the panel and reverses Interact's opening motion.
        button.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
        );
        button.focus();
      }
    },
    { signal },
  );

  return () => controller.abort();
}

export const header: ComponentDefinition = {
  id: 'header',
  name: 'Site header',
  description: 'Announcement bar, logo, tagline, account actions and a menu',
  gesture: 'Open the menu: the panel unfolds and its links follow one by one.',
  tryLabel: 'Try menu reveal',
  thumbnail: { align: 'start' },
  still: openStill,
  starter: {
    interactions: [
      {
        key: 'header-menu',
        trigger: 'click',
        sequences: [
          {
            triggerType: 'alternate',
            offset: 40,
            effects: [
              {
                key: 'header-panel',
                duration: 420,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'both',
                keyframeEffect: {
                  name: 'panel-unfold',
                  keyframes: [
                    { opacity: 0, clipPath: 'inset(0 0 100% 0 round 14px)' },
                    { opacity: 1, clipPath: 'inset(0 0 0 0 round 14px)' },
                  ],
                },
              },
              {
                key: 'header-panel',
                listContainer: panelLinks.listContainer,
                listItemSelector: panelLinks.listItemSelector,
                duration: 320,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'both',
                keyframeEffect: {
                  name: 'link-rise',
                  keyframes: [
                    { opacity: 0, transform: 'translateY(12px)' },
                    { opacity: 1, transform: 'none' },
                  ],
                },
              },
            ],
          },
        ],
      },
    ],
  },
  keys: [
    { key: 'header', label: 'Header (root)' },
    { key: 'header-title', label: 'Title' },
    { key: 'header-subtitle', label: 'Subtitle' },
    {
      key: 'header-announcement',
      label: 'Announcement',
      parentKey: 'header',
      selector: '.header-announcement',
    },
    { key: 'header-logo', label: 'Logo mark', parentKey: 'header', selector: '.header-logo' },
    {
      key: 'header-action',
      label: 'Action links',
      isList: true,
      parentKey: 'header',
      listContainer: '.header-actions',
      listItemSelector: '.header-action',
    },
    { key: 'header-menu', label: 'Menu button' },
    { key: 'header-panel', label: 'Menu panel' },
    { ...panelLinks, key: 'header-panel-link', label: 'Menu links' },
    {
      key: 'header-panel-feature',
      label: 'Menu feature',
      parentKey: 'header-panel',
      selector: '.header-panel-feature',
    },
  ],
  css,
  setup: setupDisclosure,
  html: `
    <interact-element data-interact-key="header">
      <header class="scene header">
        <p class="header-announcement">Free shipping over €80 · The workshop is open Saturdays, 10–16</p>
        <div class="header-bar">
          <interact-element data-interact-key="header-menu">
            <button class="header-menu" type="button" aria-expanded="false" aria-controls="header-panel">
              <span class="header-menu-icon" aria-hidden="true"></span>
              <span class="header-menu-label">Menu</span>
            </button>
          </interact-element>
          <a class="header-brand" href="#home" aria-label="Strata, home">
            <svg class="header-logo" viewBox="0 0 32 32" aria-hidden="true">
              <circle cx="16" cy="16" r="15" fill="none" stroke="currentColor" stroke-width="1.5" />
              <path d="M5 13c4-3 7-3 11 0s7 3 11 0M4 18c4-3 8-3 12 0s8 3 12 0M7 23c3-2 6-2 9 0s6 2 9 0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            </svg>
            <interact-element data-interact-key="header-title">
              <span class="header-title">Strata</span>
            </interact-element>
          </a>
          <interact-element data-interact-key="header-subtitle">
            <p class="header-subtitle">Natural objects &amp; field notes since 2011</p>
          </interact-element>
          <nav class="header-actions" aria-label="Account">
            <a class="header-action" href="#search">Search</a>
            <a class="header-action" href="#account">Account</a>
            <a class="header-action header-bag" href="#bag">Bag <span class="header-bag-count">2</span></a>
          </nav>
        </div>
        <interact-element data-interact-key="header-panel">
          <div class="header-panel" id="header-panel">
            <nav class="header-panel-links" aria-label="Shop">
              ${SHOP.map(
                ([label, hint]) =>
                  `<a class="header-panel-link" href="#${label.toLowerCase().replace(/\s+/g, '-')}"><span>${label}</span><small>${hint}</small></a>`,
              ).join('')}
            </nav>
            <a class="header-panel-feature" href="#new">
              ${media(photos.scallop, { clip: 'header-panel-photo', alt: '' })}
              <span class="header-panel-feature-text">
                <span class="scene-eyebrow">New this week</span>
                <span class="header-panel-feature-title">Brittany scallops, oiled and numbered</span>
              </span>
            </a>
          </div>
        </interact-element>
      </header>
    </interact-element>
  `,
};

/**
 * Shows the menu open where Interact doesn't run: in the gallery still, and on the stage under
 * Timeline (which animates the panel) and Pick (which stops the Menu button's click).
 */
function openStill(root: HTMLElement): void {
  const panel = root.querySelector<HTMLElement>('.header-panel');
  root.querySelector('.header-menu')?.setAttribute('aria-expanded', 'true');
  panel?.toggleAttribute('data-open', true);
  if (panel) panel.inert = false;
}
