import { store } from '../../store/PlaygroundStore';
import { select } from '../../store/actions';
import { nodeKind } from '../../model/entities';
import { pathKey, type ConfigPath } from '../../model/paths';
import type { Issue } from '../../model/validation';

/** The nearest node that contains a config location. */
export function nodeOf(path: ConfigPath): ConfigPath | null {
  for (let end = path.length; end >= 2; end--) {
    const candidate = path.slice(0, end);
    if (nodeKind(candidate)) return candidate;
  }
  return null;
}

/** Opens the collapsed inspector groups around an element, across shadow roots. */
function revealAncestors(element: Element): void {
  let node: Node | null = element;
  while (node) {
    if (node instanceof HTMLDetailsElement && !node.open) node.open = true;
    node = node.parentNode ?? (node instanceof ShadowRoot ? node.host : null);
  }
}

/**
 * Focuses the field showing the issue at `key` (a `pathKey()`), searching nested editors'
 * shadow roots and opening the group that holds it. Returns whether a field was found.
 */
export function focusIssueField(root: Document | ShadowRoot, key: string): boolean {
  for (const issue of root.querySelectorAll<HTMLElement>('.field-issues [data-issue]')) {
    if (issue.dataset.issue !== key) continue;
    const field = issue.closest('.field');
    if (!field) continue;
    revealAncestors(field);
    const control = field.querySelector<HTMLElement>('input, select, textarea, [contenteditable]');
    field.scrollIntoView({ block: 'center' });
    control?.focus({ preventScroll: true });
    return true;
  }
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot && focusIssueField(element.shadowRoot, key)) return true;
  }
  return false;
}

/**
 * Shows an issue in the inspector: switches Try to Customize, selects the node that holds the
 * location, then focuses the field that reports it. Without such a field, the node's own issue
 * list (shown with its settings) explains it. Returns false for a location outside any node.
 */
export function goToIssue(issue: Issue, from: Element): boolean {
  const path = nodeOf(issue.path);
  if (!path) return false;
  from.dispatchEvent(
    new CustomEvent('navigate', { detail: 'edit', bubbles: true, composed: true }),
  );
  store.dispatch(select({ path }));
  const key = pathKey(issue.path);
  // Editors render on the state change; Customize moves focus on the next frame, so go after it.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (focusIssueField(document, key)) return;
      const inspector = document.querySelector<HTMLElement>('pg-inspector');
      if (!inspector) return;
      inspector.tabIndex = -1;
      inspector.focus({ preventScroll: true });
    }),
  );
  return true;
}
