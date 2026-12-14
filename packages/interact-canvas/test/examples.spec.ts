import { describe, expect, it } from 'vitest';
import { validateInteractConfig } from '@wix/interact-validate';
import {
  clickToPlayConfig,
  galleryConfig,
  introConfig,
  pointerConfig,
  swirlConfig,
} from '../examples/configs';
import { showcaseConfig } from '../examples/kampos/configs';
import { landingConfig } from '../examples/landing/configs';
import { journeyConfig } from '../examples/journey/configs';

describe('example configs', () => {
  it.each([
    ['swirl', swirlConfig],
    ['intro', introConfig],
    ['click to play', clickToPlayConfig],
    ['gallery', galleryConfig(3)],
    ['pointer', pointerConfig],
    ['kampos showcase', showcaseConfig],
    ['landing page', landingConfig],
    ['journey', journeyConfig],
  ])('%s passes validation without errors or warnings', (_, config) => {
    const result = validateInteractConfig(config);

    expect(result.errors.filter(({ severity }) => severity !== 'info')).toEqual([]);
    expect(result.valid).toBe(true);
  });
});
