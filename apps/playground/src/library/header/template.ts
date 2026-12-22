import type { ComponentDefinition } from '../types';
import css from './header.css?inline';

export const header: ComponentDefinition = {
  id: 'header',
  name: 'Site header',
  description: 'Announcement bar, logo, tagline and account actions',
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
  ],
  css,
  html: `
    <interact-element data-interact-key="header">
      <header class="scene header">
        <p class="header-announcement">Free shipping over €80 · The workshop is open Saturdays, 10–16</p>
        <div class="header-bar">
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
      </header>
    </interact-element>
  `,
};
