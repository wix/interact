import { store, type LearnStore } from '../../store/LearnStore';
import { esc, PLAYGROUND_GALLERY } from '../../utils/dom';

type Confirming = 'reset' | 'blank' | null;

const CONFIRMATIONS: Record<Exclude<Confirming, null>, [question: string, action: string]> = {
  reset: [
    'Put back the starter config and go to the first step? Your edits to this lesson are lost.',
    'Reset lesson',
  ],
  blank: [
    'Replace your config with an empty one? Your edits to this lesson are lost.',
    'Start blank',
  ],
};

/**
 * The ways on from the lesson, under the config so the lesson and its JSON stay together on
 * screen. Starting blank and resetting replace the draft, so both ask first.
 */
export class LearnActions extends HTMLElement {
  store: LearnStore = store;
  private confirming: Confirming = null;

  connectedCallback(): void {
    if (!this.querySelector('.learn-actions')) this.addEventListener('click', this.onClick);
    this.render();
  }

  private render(): void {
    const confirm = this.confirming ? CONFIRMATIONS[this.confirming] : undefined;
    this.innerHTML = `
      <div class="learn-actions" role="group" aria-label="More">
        <button type="button" class="learn-link-button" id="add-another">Add another interaction</button>
        <a class="learn-link-button" id="choose-example" href="${PLAYGROUND_GALLERY}">Choose another example</a>
        <button type="button" class="learn-link-button" id="start-blank">Start blank</button>
        <button type="button" class="learn-link-button" id="reset-lesson">Reset lesson</button>
        <button type="button" class="learn-link-button" id="edit-json">Edit JSON</button>
      </div>
      ${
        confirm
          ? `<div class="learn-confirm" role="group" aria-labelledby="learn-confirm-text">
              <p id="learn-confirm-text">${esc(confirm[0])}</p>
              <button type="button" class="learn-button learn-button--danger" id="confirm-yes">${esc(confirm[1])}</button>
              <button type="button" class="learn-button learn-button--secondary" id="confirm-no">Cancel</button>
            </div>`
          : ''
      }`;
  }

  private ask(confirming: Confirming, returnTo?: string): void {
    this.confirming = confirming;
    this.render();
    const focus = confirming ? '#confirm-no' : returnTo;
    if (focus) this.querySelector<HTMLElement>(focus)?.focus();
  }

  /** After the draft changes, the lesson's question is where the learner picks up. */
  private focusQuestion(): void {
    document.getElementById('learn-step-title')?.focus();
  }

  private onClick = (event: Event): void => {
    const button = (event.target as Element).closest<HTMLElement>('button');
    if (!button || !this.contains(button)) return;
    switch (button.id) {
      case 'add-another':
        this.store.addInteraction();
        return this.focusQuestion();
      case 'start-blank':
        return this.ask('blank');
      case 'reset-lesson':
        return this.ask('reset');
      case 'confirm-no':
        return this.ask(null, this.confirming === 'reset' ? '#reset-lesson' : '#start-blank');
      case 'confirm-yes': {
        const what = this.confirming;
        this.ask(null);
        if (what === 'reset') this.store.reset();
        else this.store.startBlank();
        return this.focusQuestion();
      }
      case 'edit-json':
        this.store.setJsonMode('edit');
        document.getElementById('json-editor')?.focus();
        return;
    }
  };
}

if (!customElements.get('learn-actions')) customElements.define('learn-actions', LearnActions);
