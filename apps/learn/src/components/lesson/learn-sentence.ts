import type { Focus } from '../../model/draft';
import { store, type LearnStore } from '../../store/LearnStore';
import { sentence } from '../../model/draft';
import { esc } from '../../utils/dom';

export const OPEN_CONTROL_EVENT = 'learn-open-control';

export interface OpenControlDetail {
  step: string;
  control: string;
  /** The interaction and effect to show first, when the control is about a particular one. */
  focus?: Focus;
}

/**
 * The focused interaction in words, above the preview. Every choice in it is a button that opens
 * the step and control that change it.
 */
export class LearnSentence extends HTMLElement {
  store: LearnStore = store;
  private onChange = () => this.render();

  connectedCallback(): void {
    this.store.addEventListener('change', this.onChange);
    this.addEventListener('click', this.onClick);
    this.render();
  }

  disconnectedCallback(): void {
    this.store.removeEventListener('change', this.onChange);
    this.removeEventListener('click', this.onClick);
  }

  private onClick = (event: Event): void => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-step]');
    if (!button) return;
    this.dispatchEvent(
      new CustomEvent<OpenControlDetail>(OPEN_CONTROL_EVENT, {
        bubbles: true,
        detail: { step: button.dataset.step!, control: button.dataset.control! },
      }),
    );
  };

  private render(): void {
    const { draft, lesson, lessonId } = this.store.getState();
    const html = sentence(draft.config, lesson, lessonId, draft.focus)
      .map((part) =>
        typeof part === 'string'
          ? esc(part)
          : `<button type="button" class="learn-phrase" data-step="${part.step}" data-control="${part.control}">${esc(part.text)}</button>`,
      )
      .join('');
    const focused = this.querySelector<HTMLElement>('button:focus')?.dataset.control;
    this.innerHTML = `<p class="learn-sentence" aria-describedby="learn-sentence-hint">${html}</p>
      <p class="learn-sentence-hint" id="learn-sentence-hint">Select a highlighted phrase to change it.</p>`;
    if (focused) this.querySelector<HTMLElement>(`button[data-control="${focused}"]`)?.focus();
  }
}

if (!customElements.get('learn-sentence')) customElements.define('learn-sentence', LearnSentence);
