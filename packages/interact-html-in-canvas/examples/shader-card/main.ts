import { htmlShaderEffect } from '../../src';
import { start } from '../shared/boot';
import { config, water } from './config';

start(config, { water: htmlShaderEffect(water) });
