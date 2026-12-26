import { lessons } from '../../lessons';
import { store, type LearnStore } from '../../store/LearnStore';
import { esc, PLAYGROUND_GALLERY } from '../../utils/dom';

/** The hash a lesson opens at, e.g. `#/card`. */
export function lessonHash(id: string): string {
  return `#/${id}`;
}

/** The lesson a hash names, if it names one. */
export function lessonFromHash(hash: string): string | undefined {
  const id = /^#\/([\w-]+)$/.exec(hash)?.[1];
  return id && lessons.some((lesson) => lesson.id === id) ? id : undefined;
}

/**
 * The lesson index: a short list in pairs, not a second gallery. Each lesson is a link, so it can
 * be shared and Back returns to the one before; browsing every example is the playground's job.
 */
export class LearnLessons extends HTMLElement {
  store: LearnStore = store;
  private onChange = () => this.render();

  connectedCallback(): void {
    if (!this.querySelector('details')) {
      this.innerHTML = `<details class="learn-lessons">
        <summary></summary>
        <nav aria-label="Lessons"><div class="learn-lessons-list"></div>
          <p class="learn-lessons-more">Every example, with every option: <a href="${PLAYGROUND_GALLERY}">the playground gallery</a>.</p>
        </nav>
      </details>`;
      this.addEventListener('click', this.onClick);
    }
    this.store.addEventListener('change', this.onChange);
    this.render();
  }

  disconnectedCallback(): void {
    this.store.removeEventListener('change', this.onChange);
  }

  /**
   * The link itself opens the lesson: the browser adds a history entry and the app opens the
   * lesson on `hashchange`. Opening it here first would rewrite the current entry, and Back
   * would leave the app.
   */
  private onClick = (event: Event): void => {
    if ((event.target as Element).closest('a[data-lesson]'))
      this.querySelector('details')!.open = false;
  };

  private render(): void {
    const { lessonId } = this.store.getState();
    const index = lessons.findIndex((lesson) => lesson.id === lessonId);
    this.querySelector('summary')!.textContent = `Lessons · ${index + 1} of ${lessons.length}`;
    const groups = [...new Set(lessons.map((lesson) => lesson.group))];
    this.querySelector('.learn-lessons-list')!.innerHTML = groups
      .map(
        (group) => `<h2 class="learn-lessons-group">${esc(group)}</h2>
        <ol>${lessons
          .filter((lesson) => lesson.group === group)
          .map(
            (lesson) =>
              `<li><a href="${lessonHash(lesson.id)}" data-lesson="${esc(lesson.id)}"${lesson.id === lessonId ? ' aria-current="page"' : ''}>${esc(lesson.title)}</a></li>`,
          )
          .join('')}</ol>`,
      )
      .join('');
  }
}

if (!customElements.get('learn-lessons')) customElements.define('learn-lessons', LearnLessons);
