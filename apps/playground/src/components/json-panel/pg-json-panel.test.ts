// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { store } from '../../store/PlaygroundStore';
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
