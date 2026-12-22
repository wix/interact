import type { KamposModule } from '@wix/interact-canvas/kampos';
import { landingEffects } from '../../../interact-canvas/examples/landing/effects';
import * as kamposModule from 'kampos';
import { createHtmlKamposEffects } from '../../src/kampos';
import { start } from '../shared/boot';
import { config, scenes } from './config';

const kampos = kamposModule as unknown as KamposModule;

start(
  config,
  createHtmlKamposEffects({ ...kampos, effects: { ...kampos.effects, ...landingEffects } }, scenes),
);
