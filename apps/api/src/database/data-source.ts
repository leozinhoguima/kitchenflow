import '../load-env.js';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildDbOptions } from './db-options.js';

/** DataSource usado pela CLI do TypeORM (migration:run / revert). */
export default new DataSource(buildDbOptions());
