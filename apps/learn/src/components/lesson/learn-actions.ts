import { store, type LearnStore } from '../../store/LearnStore';
import { playgroundHandoff } from '../../model/handoff';
import { copyText, esc, pickJsonFile, PLAYGROUND_GALLERY } from '../../utils/dom';

type Confirming = 'reset' | 'blank' | null;

const CONFIRMATIONS: Record<Exclude<Confirming, null>, [question: string, action: string]> = {
  reset: [
    'Put back the starter config and go to the first step? Undo brings your edits back.',
    'Reset lesson',
  ],
  blank: ['Replace your config with an empty one? Undo brings it back.', 'Start blank'],
};

/**
 * The ways on from the lesson, under the config so the lesson and its JSON stay together on
 * screen: undo, a fresh start, the JSON, and the playground. Starting blank and resetting
 * replace the draft, so both ask first.
 */
export class LearnActions extends HTMLElement {
  store: LearnStore = store;
  private confirming: Confirming = null;
  private status = '';
  private onChange = () => this.sync();

  connectedCallback(): void {
    if (!this.querySelector('.learn-actions')) {
      this.addEventListener('click', this.onClick);
      this.render();
    }
    this.store.addEventListener('change', this.onChange);
    this.sync();
  }

  disconnectedCallback(): void {
    this.store.removeEventListener('change', this.onChange);
  }

  private render(): void {
    const confirm = this.confirming ? CONFIRMATIONS[this.confirming] : undefined;
    this.innerHTML = `
      <div class="learn-actions" role="group" aria-label="More">
        <button type="button" class="learn-link-button" id="undo" aria-keyshortcuts="Control+Z Meta+Z">Undo</button>
        <button type="button" class="learn-link-button" id="redo" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y">Redo</button>
        <button type="button" class="learn-link-button" id="add-another">Add another interaction</button>
        <a class="learn-link-button" id="choose-example" href="${PLAYGROUND_GALLERY}">Choose another example</a>
        <button type="button" class="learn-link-button" id="start-blank">Start blank</button>
        <button type="button" class="learn-link-button" id="reset-lesson">Reset lesson</button>
        <button type="button" class="learn-link-button" id="edit-json">Edit JSON</button>
        <button type="button" class="learn-link-button" id="import-json">Import JSON</button>
        <a class="learn-link-button" id="open-playground" href="#">Open in the playground</a>
      </div>
      <p class="learn-status learn-actions-status" role="status" id="learn-actions-status">${esc(this.status)}</p>
      ${
        confirm
          ? `<div class="learn-confirm" role="group" aria-labelledby="learn-confirm-text">
              <p id="learn-confirm-text">${esc(confirm[0])}</p>
              <button type="button" class="learn-button learn-button--danger" id="confirm-yes">${esc(confirm[1])}</button>
              <button type="button" class="learn-button learn-button--secondary" id="confirm-no">Cancel</button>
            </div>`
          : ''
      }`;
    this.sync();
  }

  /**
   * Keeps Undo, Redo and the playground link in step with the draft without rendering again,
   * so focus stays on the button just pressed. Unavailable buttons stay focusable and say so.
   */
  private sync(): void {
    const undo = this.querySelector<HTMLButtonElement>('#undo');
    const redo = this.querySelector<HTMLButtonElement>('#redo');
    undo?.setAttribute('aria-disabled', String(!this.store.canUndo));
    redo?.setAttribute('aria-disabled', String(!this.store.canRedo));
    const link = this.querySelector<HTMLAnchorElement>('#open-playground');
    if (link) {
      const { lessonId, draft } = this.store.getState();
      link.href = playgroundHandoff(lessonId, draft.config).href;
      // A note about this draft no longer holds once it changes.
      delete link.dataset.confirmed;
    }
  }

  private setStatus(text: string): void {
    this.status = text;
    const status = this.querySelector('#learn-actions-status');
    if (status) status.textContent = text;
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

  undo(): void {
    if (!this.store.canUndo) return this.setStatus('Nothing to undo.');
    this.store.undo();
    this.setStatus('Undone.');
  }

  redo(): void {
    if (!this.store.canRedo) return this.setStatus('Nothing to redo.');
    this.store.redo();
    this.setStatus('Redone.');
  }

  /**
   * Hands the config to the playground. A config that fits in a link travels in it; a longer one
   * goes by the clipboard, and the link opens the same scene for pasting it into the JSON panel.
   */
  private openPlayground(event: Event): void {
    const { lessonId, draft } = this.store.getState();
    const handoff = playgroundHandoff(lessonId, draft.config);
    const pending = draft.jsonText !== undefined;
    if (handoff.inLink && !pending) return;
    event.preventDefault();
    if (handoff.inLink) {
      // The JSON typed in the editor does not validate, so only the running config goes.
      this.setStatus(
        'Your JSON edits do not validate yet, so the playground gets the config the preview runs. Open the playground again to go.',
      );
      const link = this.querySelector<HTMLAnchorElement>('#open-playground');
      if (link) link.dataset.confirmed = 'true';
      return;
    }
    void copyText(handoff.json).then((ok) => {
      this.setStatus(
        ok
          ? 'This config is too long for a link, so it is on your clipboard. In the playground, open Code and paste it into the JSON panel.'
          : 'This config is too long for a link and could not be copied. Copy it from the Config panel, then paste it into the playground’s JSON panel.',
      );
      const link = this.querySelector<HTMLAnchorElement>('#open-playground');
      if (link) link.dataset.confirmed = 'true';
    });
  }

  /** Loads a config from a file's text; one that does not validate opens in Edit JSON. */
  importText(text: string): void {
    if (this.store.importJson(text)) {
      this.setStatus('Imported the config. Undo puts back the one before.');
      return this.focusQuestion();
    }
    this.setStatus('That config does not validate, so it opened in Edit JSON with its problems.');
    document.getElementById('json-editor')?.focus();
  }

  private onClick = (event: Event): void => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('#open-playground');
    if (link) {
      // A second press after the note goes straight there.
      if (link.dataset.confirmed === 'true') return;
      return this.openPlayground(event);
    }
    const button = (event.target as Element).closest<HTMLElement>('button');
    if (!button || !this.contains(button)) return;
    switch (button.id) {
      case 'undo':
        return this.undo();
      case 'redo':
        return this.redo();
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
      case 'import-json':
        void pickJsonFile().then((text) => {
          if (text !== undefined) this.importText(text);
        });
        return;
      case 'edit-json':
        this.store.setJsonMode('edit');
        document.getElementById('json-editor')?.focus();
        return;
    }
  };
}

if (!customElements.get('learn-actions')) customElements.define('learn-actions', LearnActions);
