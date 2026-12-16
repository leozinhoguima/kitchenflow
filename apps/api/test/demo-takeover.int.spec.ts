import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountsService } from '../src/accounts/accounts.service.js';
import { DemoService } from '../src/demo/demo.service.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { menuIdByKey, openTestDb, resetTestData } from './support/test-db.js';

// Testes contra o Postgres do docker-compose (npm run db:up). Sem banco no ar, são pulados.
const db = await openTestDb();

const MIN = 60_000;

describe.skipIf(!db)('a demo e os pedidos do visitante (integração com o banco)', () => {
  const ds = db!;
  const orders = new OrdersService(ds);
  const accounts = new AccountsService(ds);

  beforeEach(() => resetTestData(ds));
  afterAll(() => ds?.destroy());

  const order = async (tableNumber: number, key: string) =>
    orders.create({ tableNumber, items: [{ menuItemId: await menuIdByKey(ds, key), quantity: 1 }] });
  /** Roda a demo como se fosse `at` (uma instância nova por chamada, para não cair no limite de frequência). */
  const tick = (at: number) => new DemoService(ds).tick(new Date(at));
  const statusOf = async (id: string) => (await ds.query(`SELECT status FROM orders WHERE id = $1`, [id]))[0].status as string;
  const historyOf = async (id: string) =>
    (await ds.query(`SELECT to_status, origin FROM order_events WHERE order_id = $1 ORDER BY created_at, id`, [id])) as {
      to_status: string;
      origin: string;
    }[];

  it('não mexe no pedido do visitante nos primeiros 15 minutos', async () => {
    const o = await order(7, 'hamburguer');
    expect(o.source).toBe('salao');
    const start = Date.now();
    for (const minutes of [1, 5, 10, 14]) await tick(start + minutes * MIN);

    expect(await statusOf(o.id)).toBe('novo');
    const [row] = await ds.query(`SELECT auto_deliver_at FROM orders WHERE id = $1`, [o.id]);
    expect(row.auto_deliver_at).toBeNull();
  });

  it('o prazo conta da última mudança feita pelo visitante', async () => {
    const o = await order(7, 'batata');
    await orders.updateStatus(o.id, 'preparando');
    // O preparo começou "há 10 minutos": ainda faltam 5 para a demo assumir.
    await ds.query(`UPDATE orders SET created_at = now() - interval '20 minutes', started_at = now() - interval '10 minutes' WHERE id = $1`, [o.id]);
    await tick(Date.now());
    expect(await statusOf(o.id)).toBe('preparando');
    expect((await ds.query(`SELECT auto_deliver_at FROM orders WHERE id = $1`, [o.id]))[0].auto_deliver_at).toBeNull();
  });

  it('pedido abandonado por mais de 15 minutos: a demo assume e leva até a entrega, com o histórico da demo', async () => {
    const o = await order(9, 'refri');
    const start = Date.now();

    await tick(start + 16 * MIN);
    const [planned] = await ds.query(`SELECT auto_start_at, auto_deliver_at FROM orders WHERE id = $1`, [o.id]);
    expect(planned.auto_deliver_at).not.toBeNull();
    expect(new Date(planned.auto_start_at).getTime()).toBeGreaterThanOrEqual(start + 16 * MIN);

    // Alguns minutos depois a cozinha virtual já entregou.
    await tick(start + 26 * MIN);
    expect(await statusOf(o.id)).toBe('entregue');
    const history = await historyOf(o.id);
    expect(history.map((e) => e.to_status)).toEqual(['novo', 'preparando', 'pronto', 'entregue']);
    expect(history[0].origin).not.toBe('demo');
    expect(history.slice(1).every((e) => e.origin === 'demo')).toBe(true);
  });

  it('conta do visitante sem pedido pendente e parada por 15 minutos: a demo fecha', async () => {
    const o = await order(11, 'batata');
    await orders.updateStatus(o.id, 'preparando');
    await orders.updateStatus(o.id, 'pronto');
    await orders.updateStatus(o.id, 'entregue');
    // Entregue "há 16 minutos" e nada mais aconteceu na mesa.
    await ds.query(
      `UPDATE orders SET created_at = now() - interval '30 minutes', started_at = now() - interval '25 minutes',
              ready_at = now() - interval '20 minutes', delivered_at = now() - interval '16 minutes' WHERE id = $1`,
      [o.id],
    );
    await ds.query(`UPDATE accounts SET opened_at = now() - interval '30 minutes' WHERE id = $1`, [o.accountId]);

    const start = Date.now();
    await tick(start);
    const [taken] = await ds.query(`SELECT source, auto_bill_at, auto_close_at FROM accounts WHERE id = $1`, [o.accountId]);
    expect(taken.source).toBe('demo');
    expect(taken.auto_close_at).not.toBeNull();

    await tick(start + 10 * MIN);
    const [row] = await ds.query(
      `SELECT a.status, a.total_cents, COALESCE(sum(p.amount_cents), 0)::int AS paid
         FROM accounts a LEFT JOIN account_payments p ON p.account_id = a.id WHERE a.id = $1 GROUP BY a.id`,
      [o.accountId],
    );
    expect(row.status).toBe('paga');
    expect(row.paid).toBe(row.total_cents);
    expect((await accounts.tables()).tables[10].status).toBe('livre');
  });

  it('conta do visitante com pedido ainda recente não é assumida', async () => {
    const o = await order(11, 'batata');
    await orders.updateStatus(o.id, 'preparando');
    await orders.updateStatus(o.id, 'pronto');
    await orders.updateStatus(o.id, 'entregue');
    await tick(Date.now() + 5 * MIN);
    const [row] = await ds.query(`SELECT source, status FROM accounts WHERE id = $1`, [o.accountId]);
    expect(row).toMatchObject({ source: 'salao', status: 'aberta' });
  });
});
