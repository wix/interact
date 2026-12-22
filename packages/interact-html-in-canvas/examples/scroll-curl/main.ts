import { curl, slices } from '../../src';
import { start } from '../shared/boot';
import { config } from './config';

start(config, { curl, slices });
