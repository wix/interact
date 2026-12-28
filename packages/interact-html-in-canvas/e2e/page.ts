/** Puts the packages on `window`, for the browser tests that build their own scenes. */
import * as canvas from '@wix/interact-canvas';
import type { KamposModule } from '@wix/interact-canvas/kampos';
import * as kamposModule from 'kampos';
import * as library from '../src/index';
import { createHtmlKamposEffects } from '../src/kampos';

const modules = {
  library,
  canvas,
  createHtmlKamposEffects,
  kampos: kamposModule as unknown as KamposModule,
};

export type Modules = typeof modules;

Object.assign(window, { modules });
