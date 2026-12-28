import { htmlShaderEffect } from '../../src';
import { start } from '../shared/boot';
import { config, prism } from './config';

start(config, { prism: htmlShaderEffect(prism) });
