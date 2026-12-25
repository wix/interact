import { matchReport, type ElementAddress } from '@wix/interact-scenes';
import { esc } from '../../utils/dom';

/** Asks the stage to outline the elements an address matches. */
export const HIGHLIGHT_EVENT = 'pg-highlight-address';

export type HighlightDetail = ElementAddress & { listItemSelector?: string };

function message(componentId: string, ref: HighlightDetail): { tone: string; html: string } {
  const report = matchReport(componentId, ref);
  switch (report.kind) {
    case 'none':
      return { tone: '', html: '' };
    case 'runtime':
      return {
        tone: 'info',
        html: 'SplitText creates these parts when the preview runs. Pick on the stage to see them.',
      };
    case 'unmatched':
      return {
        tone: 'warning',
        html: `Matches nothing in this scene. The config keeps <code>${esc(describe(ref))}</code> as written: check the key and selectors here, or choose an element above.`,
      };
    case 'matches':
      return {
        tone: '',
        html: `${report.count} ${report.count === 1 ? 'match' : 'matches'} in this scene <button type="button" class="link" data-highlight>Highlight</button>`,
      };
  }
}

function describe({ key, listContainer, listItemSelector, selector }: HighlightDetail): string {
  return [key, listContainer, listItemSelector, selector].filter(Boolean).join(' · ');
}

/**
 * Says how many elements of the example a source or target address matches, and offers to
 * highlight them. Rewrites only when the text changes, so a focused button survives updates.
 */
export function renderMatchNote(
  host: HTMLElement,
  componentId: string,
  ref: HighlightDetail | null,
): void {
  const { tone, html } = ref ? message(componentId, ref) : { tone: '', html: '' };
  host.hidden = !html;
  host.className = `match-note ${tone}`;
  host.dataset.ref = JSON.stringify(ref ?? {});
  if (host.dataset.html !== html) {
    host.dataset.html = html;
    host.innerHTML = html;
  }
  if (!host.dataset.bound) {
    host.dataset.bound = 'true';
    host.addEventListener('click', (event) => {
      if (!(event.target as Element).closest('[data-highlight]')) return;
      host.dispatchEvent(
        new CustomEvent<HighlightDetail>(HIGHLIGHT_EVENT, {
          detail: JSON.parse(host.dataset.ref!),
          bubbles: true,
          composed: true,
        }),
      );
    });
  }
}

/** Address fields of a config node, without the rest of it. */
export function addressOf(node: Record<string, unknown>, fallbackKey?: string): HighlightDetail {
  const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
  return {
    key: text(node.key) ?? fallbackKey,
    listContainer: text(node.listContainer),
    listItemSelector: text(node.listItemSelector),
    selector: text(node.selector),
  };
}
