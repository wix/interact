// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { LearnApp } from './components/app/learn-app';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('learn-app', () => {
  it('is registered under the learn- prefix', () => {
    expect(customElements.get('learn-app')).toBe(LearnApp);
  });

  it('renders its heading once, however often it is connected', () => {
    const app = document.createElement('learn-app');
    document.body.appendChild(app);
    app.remove();
    document.body.appendChild(app);

    const headings = app.querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe('Learn Interact');
  });
});
