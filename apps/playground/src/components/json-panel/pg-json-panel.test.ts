// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { store } from '../../store/PlaygroundStore';
import { setConfig, setField } from '../../store/actions';
import './pg-json-panel';

vi.hoisted(() => {
  CSSStyleSheet.prototype.replaceSync ??= () => {};
});

afterEach(() => document.body.replaceChildren());

it('keeps structurally invalid text out of the inspector and commits a correction on blur', () => {
  const before = store.getState().config;
  const panel = document.body.appendChild(document.createElement('pg-json-panel'));
  const editor = panel.shadowRoot!.querySelector<HTMLElement>('[role=textbox]')!;
  function commit(text: string) {
    editor.textContent = text;
    editor.dispatchEvent(new Event('input'));
    editor.dispatchEvent(new Event('blur'));
  }

  const invalid = '{"interactions":[null]}';
  commit(invalid);
  expect(store.getState().jsonDraft?.text).toBe(invalid);
  expect(store.getState().config).toBe(before);
  expect(store.getState().previewConfig).toBe(before);
  expect(editor.textContent).toBe(invalid);

  commit('{"interactions":[]}');
  expect(store.getState().jsonDraft).toBeNull();
  expect(store.getState().config).toEqual({ interactions: [], effects: {} });
  expect(store.getState().previewConfig).toBe(store.getState().config);
});

it('links a config error to the node that holds it', () => {
  store.dispatch(
    setConfig({
      interactions: [
        {
          key: 'card',
          trigger: 'hover',
          effects: [{ duration: 300, keyframeEffect: { name: 'k', keyframes: [{ opacity: 0 }] } }],
        },
      ],
    }),
  );
  store.dispatch(setField(['interactions', 0, 'effects', 0, 'duration'], -5));
  const panel = document.body.appendChild(document.createElement('pg-json-panel'));
  const navigate = vi.fn();
  document.body.addEventListener('navigate', navigate);
  const link = panel.shadowRoot!.querySelector<HTMLButtonElement>('.status .issue-link')!;
  expect(link.textContent).toContain('Interaction 1 (hover) › Effect 1');
  link.click();
  expect(store.getState().selection).toEqual({ path: ['interactions', 0, 'effects', 0] });
  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ detail: 'edit' }));
  document.body.removeEventListener('navigate', navigate);
});
