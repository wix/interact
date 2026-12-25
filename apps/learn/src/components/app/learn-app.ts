/**
 * The guided builder's root element. For now it renders only the page frame; the lesson,
 * stage and step components mount inside it in later steps of the plan.
 */
export class LearnApp extends HTMLElement {
  connectedCallback(): void {
    if (this.childElementCount > 0) return;
    this.innerHTML = `
      <main>
        <h1>Learn Interact</h1>
        <p>
          Guided lessons are on their way. Until then, browse working examples in the
          <a href="../playground/">playground</a>.
        </p>
      </main>
    `;
  }
}

if (!customElements.get('learn-app')) {
  customElements.define('learn-app', LearnApp);
}
