import '../stage/learn-stage';
import '../lesson/learn-sentence';
import '../lesson/learn-lesson';
import '../lesson/learn-actions';
import '../json/learn-json';
import { store, type LearnStore } from '../../store/LearnStore';
import { esc, PLAYGROUND_GALLERY } from '../../utils/dom';

/**
 * The guided builder's shell: the live example with its sentence on one side, the current
 * question and the config on the other. Narrow screens stack the example over the question.
 */
export class LearnApp extends HTMLElement {
  store: LearnStore = store;
  private onChange = () => this.renderHeading();

  connectedCallback(): void {
    if (this.childElementCount === 0) {
      this.innerHTML = `
        <a class="learn-skip" href="#learn-step-title">Skip to the current step</a>
        <header class="learn-header">
          <p class="learn-brand"><span>Interact</span> · Learn</p>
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
    this.querySelector('.learn-skip')!.addEventListener('click', this.onSkip);
    this.renderHeading();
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
