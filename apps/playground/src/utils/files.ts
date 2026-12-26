import type { PlaygroundStore } from '../store/PlaygroundStore';
import { setBottomPanel, setConfig, setJsonDraft } from '../store/actions';
import { parseConfigText } from '../model/validation';

/**
 * Loads config JSON into the active example: a valid config replaces the draft (undoably);
 * invalid text opens in the JSON panel for correction. Returns whether the config loaded.
 */
export function loadConfigText(store: PlaygroundStore, text: string): boolean {
  const { config, issues } = parseConfigText(text);
  store.dispatch(config ? setConfig(config) : setJsonDraft({ text, issues }));
  if (!config) store.dispatch(setBottomPanel('json'));
  return !!config;
}

/**
 * Asks for a JSON file and loads it into the active example. A valid config replaces the draft
 * (undoably); invalid text opens in the JSON panel for correction. Resolves `false` if no file
 * was chosen.
 */
export function importConfigFile(store: PlaygroundStore): Promise<boolean> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('cancel', () => resolve(false));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(false);
      file.text().then((text) => {
        loadConfigText(store, text);
        resolve(true);
      });
    });
    input.click();
  });
}
