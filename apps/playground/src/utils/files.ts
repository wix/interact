import type { PlaygroundStore } from '../store/PlaygroundStore';
import { setBottomPanel, setConfig, setJsonDraft } from '../store/actions';
import { parseConfigText } from '../model/validation';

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
        const { config, issues } = parseConfigText(text);
        store.dispatch(config ? setConfig(config) : setJsonDraft({ text, issues }));
        if (!config) store.dispatch(setBottomPanel('json'));
        resolve(true);
      });
    });
    input.click();
  });
}
