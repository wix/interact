import { store, type ChangeDetail, type LearnStore } from '../../store/LearnStore';
import { plainConfig, stepFields } from '../../model/draft';
import { formatJson, tokenizeJson, type TextRange } from '../../model/json';
import { pathKey, pathLabel, type ConfigPath } from '../../model/paths';
import { routeIssues } from '../../model/routing';
import { copyText, esc } from '../../utils/dom';
import { OPEN_CONTROL_EVENT, type OpenControlDetail } from '../lesson/learn-sentence';

const TYPING_DELAY = 400;

/**
 * Colours JSON and marks ranges. Every segment between two boundaries gets one span with the
 * classes of the token and the marks it sits in, so overlapping marks need no nesting.
 */
function highlightJson(text: string, marks: { range: TextRange; className: string }[]): string {
  const tokens = tokenizeJson(text);
  const points = new Set([0, text.length]);
  for (const t of tokens) points.add(t.start).add(t.end);
  for (const { range } of marks) points.add(range.start).add(range.end);
  const sorted = [...points].sort((a, b) => a - b);
  let html = '';
  let t = 0;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const [start, end] = [sorted[i], sorted[i + 1]];
    while (t < tokens.length && tokens[t].end <= start) t += 1;
    const token = tokens[t] && tokens[t].start <= start ? tokens[t] : undefined;
    const classes = [
      token ? `json-${token.kind}` : '',
      ...marks
        .filter(({ range }) => range.start <= start && end <= range.end)
        .map((m) => m.className),
    ].filter(Boolean);
    const chunk = esc(text.slice(start, end));
    html += classes.length ? `<span class="${classes.join(' ')}">${chunk}</span>` : chunk;
  }
  return html;
}

/**
 * The config as JSON beside the lesson. By default it marks the fields the last change wrote and
 * the ones the current step is about; Edit JSON makes the same draft editable as text.
 */
export class LearnJson extends HTMLElement {
  store: LearnStore = store;
  private typing?: ReturnType<typeof setTimeout>;
  /** Set while the editor's own text is being applied, so the draft does not overwrite it. */
  private applyingOwnText = false;
  private copyStatus = '';
  private onChange = (event: Event) =>
    this.update((event as CustomEvent<ChangeDetail>).detail.kind);

  connectedCallback(): void {
    if (!this.querySelector('.learn-json')) {
      this.innerHTML = `
        <section class="learn-json" aria-labelledby="learn-json-title">
          <header class="learn-json-header">
            <h2 id="learn-json-title">Config</h2>
            <div class="learn-segmented" role="group" aria-label="JSON view">
              <button type="button" id="json-mode-field" aria-pressed="true">Changed field</button>
              <button type="button" id="json-mode-edit" aria-pressed="false">Edit JSON</button>
            </div>
            <button type="button" class="learn-button learn-button--small" id="json-copy">Copy</button>
          </header>
          <p class="learn-json-caption" id="learn-json-caption"></p>
          <pre class="learn-json-code" tabindex="0" aria-labelledby="learn-json-title" aria-describedby="learn-json-caption"></pre>
          <textarea id="json-editor" class="learn-json-code" spellcheck="false" autocapitalize="off" autocomplete="off" aria-labelledby="learn-json-title" aria-describedby="learn-json-status" hidden></textarea>
          <div class="learn-json-status" id="learn-json-status" role="status"></div>
        </section>`;
      this.querySelector('#json-mode-field')!.addEventListener('click', () =>
        this.store.setJsonMode('field'),
      );
      this.querySelector('#json-mode-edit')!.addEventListener('click', () => {
        this.store.setJsonMode('edit');
        this.editor.focus();
      });
      this.querySelector('#json-copy')!.addEventListener('click', () => this.copy());
      this.editor.addEventListener('input', () => {
        clearTimeout(this.typing);
        this.typing = setTimeout(() => this.commitText(), TYPING_DELAY);
      });
      this.editor.addEventListener('blur', () => {
        if (this.typing) this.commitText();
      });
      this.addEventListener('click', (event) => {
        const issue = (event.target as Element).closest<HTMLElement>('[data-issue]');
        if (issue) return this.goToIssue(Number(issue.dataset.issue));
        if ((event.target as Element).closest('#json-discard')) {
          this.store.discardJsonText();
          this.editor.focus();
        }
      });
    }
    this.store.addEventListener('change', this.onChange);
    this.update('lesson');
  }

  disconnectedCallback(): void {
    this.store.removeEventListener('change', this.onChange);
    clearTimeout(this.typing);
  }

  private get editor(): HTMLTextAreaElement {
    return this.querySelector<HTMLTextAreaElement>('#json-editor')!;
  }

  private commitText(): void {
    clearTimeout(this.typing);
    this.typing = undefined;
    this.applyingOwnText = true;
    try {
      this.store.setJsonText(this.editor.value);
    } finally {
      this.applyingOwnText = false;
    }
  }

  private async copy(): Promise<void> {
    const ok = await copyText(
      JSON.stringify(plainConfig(this.store.getState().draft.config), null, 2),
    );
    this.copyStatus = ok ? 'Copied the config.' : 'Copy failed: select the JSON and copy it.';
    this.update('view');
  }

  private update(kind: ChangeDetail['kind']): void {
    const { draft, codeOpen, jsonMode } = this.store.getState();
    if (kind !== 'view') this.copyStatus = '';
    this.hidden = !codeOpen;
    const editing = jsonMode === 'edit';
    this.querySelector('#json-mode-field')!.setAttribute('aria-pressed', String(!editing));
    this.querySelector('#json-mode-edit')!.setAttribute('aria-pressed', String(editing));
    const pre = this.querySelector<HTMLElement>('pre')!;
    pre.hidden = editing;
    this.editor.hidden = !editing;

    const formatted = formatJson(plainConfig(draft.config));
    const caption = this.querySelector('#learn-json-caption')!;
    const status = this.querySelector('#learn-json-status')!;

    if (editing) {
      caption.textContent =
        'Edits apply as soon as the JSON is valid. The guided steps keep working on the same config.';
      const text = draft.jsonText ?? formatted.text;
      // While the learner types, their own text stays as typed, even once it validates.
      if (!this.applyingOwnText && this.editor.value !== text) this.editor.value = text;
      status.innerHTML = draft.jsonErrors?.length
        ? `<p class="learn-error">The preview keeps the last valid config until this is fixed:</p>
           <ul>${this.issueItems()}</ul>
           <button type="button" class="learn-button learn-button--small learn-button--secondary" id="json-discard">Discard JSON changes</button>`
        : esc(this.copyStatus);
      return;
    }

    const changed = this.ranges(formatted.ranges, draft.lastEdit);
    const step = this.ranges(formatted.ranges, stepFields(draft.config, draft.focus, draft.step));
    pre.innerHTML = highlightJson(formatted.text, [
      ...step.map(({ range }) => ({ range, className: 'json-step' })),
      ...changed.map(({ range }) => ({ range, className: 'json-changed' })),
    ]);
    caption.innerHTML = changed.length
      ? `Last change: ${changed.map(({ path }) => `<code>${esc(pathLabel(path))}</code>`).join(', ')}`
      : 'Change something in the lesson and the field it writes is marked here.';
    status.innerHTML =
      draft.jsonText !== undefined
        ? '<p class="learn-error">Your JSON edits have errors and are not applied. Open Edit JSON to fix or discard them.</p>'
        : esc(this.copyStatus);
    const first =
      pre.querySelector<HTMLElement>('.json-changed') ??
      pre.querySelector<HTMLElement>('.json-step');
    // Near the top, so the change shows even when only the top of the panel is on screen.
    if (first)
      pre.scrollTop = Math.max(
        0,
        first.offsetTop - 2 * parseFloat(getComputedStyle(pre).lineHeight || '19'),
      );
  }

  /** Each problem, with a way to the step that teaches its field when there is one. */
  private issueItems(): string {
    const { draft, lesson } = this.store.getState();
    if (!draft.jsonIssues)
      return (draft.jsonErrors ?? []).map((e) => `<li>${esc(e)}</li>`).join('');
    return routeIssues(draft.jsonText, draft.jsonIssues)
      .map(({ text, route }, i) => {
        const title = route && lesson?.steps[route.step].title;
        const go = title
          ? ` <button type="button" class="learn-link-button" data-issue="${i}">Go to ${esc(title)}</button>`
          : '';
        return `<li>${esc(text)}${go}</li>`;
      })
      .join('');
  }

  /** Opens the step and control a problem's field is taught in. */
  private goToIssue(index: number): void {
    const { draft } = this.store.getState();
    const route = routeIssues(draft.jsonText, draft.jsonIssues)[index]?.route;
    if (!route) return;
    this.dispatchEvent(
      new CustomEvent<OpenControlDetail>(OPEN_CONTROL_EVENT, {
        bubbles: true,
        detail: { step: route.step, control: route.control ?? '', focus: route.focus },
      }),
    );
  }

  private ranges(ranges: Map<string, TextRange>, paths: ConfigPath[]) {
    return paths.flatMap((path) => {
      const range = ranges.get(pathKey(path));
      return range ? [{ path, range }] : [];
    });
  }
}

if (!customElements.get('learn-json')) customElements.define('learn-json', LearnJson);
