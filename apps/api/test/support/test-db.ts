import 'reflect-metadata';
import pg from 'pg';
import { DataSource } from 'typeorm';
import { buildDbOptions } from '../../src/database/db-options.js';
import { MenuItem } from '../../src/database/entities/menu-item.entity.js';
import { MENU_SEED } from '../../src/demo/menu-seed.js';
import { saoPauloDate } from '../../src/demo/sao-paulo-date.js';

/**
 * Banco dos testes de integração: um banco separado no Postgres do docker-compose,
 * para não apagar os dados de quem está usando o app localmente.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://kitchenflow:kitchenflow@localhost:5433/kitchenflow_test';

/** Abre o banco de testes (cria se faltar e roda as migrations). Devolve null se o Postgres não estiver no ar. */
export async function openTestDb(): Promise<DataSource | null> {
  const adminUrl = new URL(TEST_DATABASE_URL);
  const dbName = decodeURIComponent(adminUrl.pathname.slice(1));
  adminUrl.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: adminUrl.toString(), connectionTimeoutMillis: 2_000 });
  try {
    await admin.connect();
  } catch {
    return null;
  }
  try {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (!exists.rowCount) await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`);
  } finally {
    await admin.end();
  }

  process.env.DATABASE_URL = TEST_DATABASE_URL;
  const ds = new DataSource({ ...buildDbOptions(), url: TEST_DATABASE_URL });
  await ds.initialize();
  await ds.runMigrations();
  return ds;
}

/** Banco limpo com o cardápio da demo, e a demo "em dia" (não gera pedidos sozinha durante o teste). */
export async function resetTestData(ds: DataSource): Promise<void> {
  await ds.query(`TRUNCATE order_events, order_items, orders, account_payments, accounts, menu_items RESTART IDENTITY`);
  await ds.getRepository(MenuItem).insert(
    MENU_SEED.map(({ key, name, description, station, targetMinutes, priceCents }) => ({
      key,
      name,
      description,
      station,
      targetMinutes,
      priceCents,
      active: true,
    })),
  );
  await ds.query(
    `UPDATE demo_state SET seed_date = $1, next_order_at = now() + interval '1 day' WHERE id = 1`,
    [saoPauloDate(new Date())],
  );
}

/** ID de um item do cardápio pela chave fixa (ex.: "batata"). */
export const menuIdByKey = async (ds: DataSource, key: string): Promise<string> =>
  (await ds.getRepository(MenuItem).findOneByOrFail({ key })).id;
