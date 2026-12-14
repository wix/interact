import { describe, expect, it } from 'vitest';
import { validateInteractConfig } from '@wix/interact-validate';
import { clickToPlayConfig, galleryConfig, introConfig, swirlConfig } from '../examples/configs';
import { showcaseConfig } from '../examples/kampos/configs';

describe('example configs', () => {
  it.each([
    ['swirl', swirlConfig],
    ['intro', introConfig],
    ['click to play', clickToPlayConfig],
    ['gallery', galleryConfig(3)],
    ['kampos showcase', showcaseConfig],
  ])('%s passes validation without errors or warnings', (_, config) => {
    const result = validateInteractConfig(config);

    expect(result.errors.filter(({ severity }) => severity !== 'info')).toEqual([]);
    expect(result.valid).toBe(true);
  });
});
