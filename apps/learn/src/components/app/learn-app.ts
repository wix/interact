import '../stage/learn-stage';
import '../lesson/learn-sentence';
import '../lesson/learn-lesson';
import '../lesson/learn-actions';
import './learn-lessons';
import '../json/learn-json';
import { lessonFromHash, lessonHash } from './learn-lessons';
import { store, type LearnStore } from '../../store/LearnStore';
import { esc, PLAYGROUND_GALLERY } from '../../utils/dom';

/**
 * The guided builder's shell: the live example with its sentence on one side, the current
 * question and the config on the other. Narrow screens stack the example over the question.
 */
export class LearnApp extends HTMLElement {
  store: LearnStore = store;
  private onChange = (event: Event) => {
    this.renderHeading();
    if ((event as CustomEvent<{ kind: string }>).detail.kind === 'lesson') this.syncHash();
  };
  /** A lesson link, Back or Forward, or a hash typed in the address bar. */
  private onHashChange = () => {
    const id = lessonFromHash(location.hash);
    if (id) this.store.openLesson(id);
  };

  /**
   * Undo and Redo from the keyboard, anywhere but in a field: there the browser's own undo of
   * the typing comes first.
   */
  private onKeyDown = (event: KeyboardEvent): void => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    const redo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey);
    if (!redo && !(key === 'z' && !event.shiftKey)) return;
    const typing = event
      .composedPath()
      .some(
        (node) =>
          node instanceof HTMLElement &&
          (node.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName)),
      );
    if (typing) return;
    const actions = this.querySelector<HTMLElement & { undo(): void; redo(): void }>(
      'learn-actions',
    );
    if (!actions) return;
    event.preventDefault();
    if (redo) actions.redo();
    else actions.undo();
  };

  connectedCallback(): void {
    if (this.childElementCount === 0) {
      this.innerHTML = `
        <a class="learn-skip" href="#learn-step-title">Skip to the current step</a>
        <header class="learn-header">
          <p class="learn-brand"><span>Interact</span> · Learn</p>
          <learn-lessons></learn-lessons>
          <a class="learn-header-link" href="${PLAYGROUND_GALLERY}">Playground gallery</a>
        </header>
        <main class="learn-main">
          <section class="learn-preview" aria-labelledby="learn-title">
            <h1 id="learn-title">Learn Interact</h1>
            <p class="learn-instruction"></p>
            <learn-sentence></learn-sentence>
            <learn-stage></learn-stage>
          </section>
          <section class="learn-guide" aria-label="Lesson">
            <learn-lesson></learn-lesson>
            <learn-json></learn-json>
            <learn-actions></learn-actions>
          </section>
        </main>`;
    }
    this.store.addEventListener('change', this.onChange);
    window.addEventListener('hashchange', this.onHashChange);
    document.addEventListener('keydown', this.onKeyDown);
    this.querySelector('.learn-skip')!.addEventListener('click', this.onSkip);
    // A link to a lesson opens it; otherwise the learner picks up where they left off.
    this.onHashChange();
    this.renderHeading();
  }

  /** Keeps the address naming the open lesson, without adding a history entry for it. */
  private syncHash(): void {
    const hash = lessonHash(this.store.getState().lessonId);
    if (location.hash !== hash) history.replaceState(history.state, '', hash);
  }

  /** Focuses the question without putting its id in the URL. */
  private onSkip = (event: Event): void => {
    event.preventDefault();
    const question = document.getElementById('learn-step-title');
    question?.focus({ preventScroll: true });
    // To the top, so the explanation and controls under the question show too.
    question?.scrollIntoView?.({ block: 'start' });
  };

  disconnectedCallback(): void {
    this.store.removeEventListener('change', this.onChange);
    window.removeEventListener('hashchange', this.onHashChange);
    document.removeEventListener('keydown', this.onKeyDown);
    this.querySelector('.learn-skip')?.removeEventListener('click', this.onSkip);
  }

  private renderHeading(): void {
    const { lesson } = this.store.getState();
    const title = this.querySelector('#learn-title');
    const instruction = this.querySelector('.learn-instruction');
    if (title)
      title.innerHTML = lesson
        ? `Learn Interact: <span>${esc(lesson.title)}</span>`
        : 'Learn Interact';
    if (instruction) instruction.textContent = lesson?.instruction ?? '';
  }
}

if (!customElements.get('learn-app')) {
  customElements.define('learn-app', LearnApp);
}
