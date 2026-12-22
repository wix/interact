import { filter } from '../../src';
import { start } from '../shared/boot';
import { config } from './config';

start(config, { filter });
