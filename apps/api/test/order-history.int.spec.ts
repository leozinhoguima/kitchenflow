import { ConflictException, NotFoundException } from '@nestjs/common';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Order } from '../src/database/entities/order.entity.js';
import { BACKFILL_ORDER_EVENTS_SQL } from '../src/database/migrations/1765670400000-OrderEvents.js';
import { DemoService } from '../src/demo/demo.service.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { menuIdByKey, openTestDb, resetTestData } from './support/test-db.js';

// Testes contra o Postgres do docker-compose (npm run db:up). Sem banco no ar, são pulados.
const db = await openTestDb();
if (!db) console.warn('[testes de integração] Postgres indisponível em localhost:5433: pulando.');

describe.skipIf(!db)('histórico de pedidos (integração com o banco)', () => {
  const ds = db!;
  const orders = new OrdersService(ds);

  beforeEach(() => resetTestData(ds));
  afterAll(() => ds?.destroy());

  const newOrder = async () =>
    orders.create({ tableNumber: 7, items: [{ menuItemId: await menuIdByKey(ds, 'batata'), quantity: 1 }] });

  it('registra a criação do pedido', async () => {
    const order = await newOrder();
    const { events, number, status } = await orders.history(order.id);
    expect(number).toBe(order.number);
    expect(status).toBe('novo');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ fromStatus: null, toStatus: 'novo', origin: 'app', reason: null });
    expect(events[0].createdAt).toBe(order.createdAt);
  });

  it('registra cada mudança de status em ordem cronológica, com o horário gravado no pedido', async () => {
    const order = await newOrder();
    await orders.updateStatus(order.id, 'preparando');
    await orders.updateStatus(order.id, 'pronto');
    const delivered = await orders.updateStatus(order.id, 'entregue');

    const { events } = await orders.history(order.id);
    expect(events.map((e) => [e.fromStatus, e.toStatus])).toEqual([
      [null, 'novo'],
      ['novo', 'preparando'],
      ['preparando', 'pronto'],
      ['pronto', 'entregue'],
    ]);
    expect(events.map((e) => e.createdAt)).toEqual([
      delivered.createdAt,
      delivered.startedAt,
      delivered.readyAt,
      delivered.deliveredAt,
    ]);
  });

  it('passo fora de ordem não muda o pedido nem o histórico', async () => {
    const order = await newOrder();
    await expect(orders.updateStatus(order.id, 'pronto')).rejects.toBeInstanceOf(ConflictException);
    expect((await orders.history(order.id)).events).toHaveLength(1);
    expect((await orders.get(order.id)).status).toBe('novo');
  });

  it('dois aparelhos avançando ao mesmo tempo geram um único evento', async () => {
    const order = await newOrder();
    const results = await Promise.allSettled([
      orders.updateStatus(order.id, 'preparando'),
      orders.updateStatus(order.id, 'preparando'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(ConflictException);
    expect((await orders.history(order.id)).events.map((e) => e.toStatus)).toEqual(['novo', 'preparando']);
  });

  it('pedido inexistente devolve 404', async () => {
    await expect(orders.history('00000000-0000-4000-8000-000000000000')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('a cozinha virtual da demo registra as etapas com origem "demo"', async () => {
    const t = (min: number) => new Date(Date.now() - min * 60_000);
    const repo = ds.getRepository(Order);
    const saved = await repo.save(
      repo.create({
        tableNumber: 3,
        status: 'novo',
        source: 'demo',
        targetMinutes: 8,
        createdAt: t(20),
        autoStartAt: t(18),
        autoReadyAt: t(10),
        autoDeliverAt: t(5),
        items: [{ menuItemId: await menuIdByKey(ds, 'batata'), quantity: 1, station: 'fritura', targetMinutes: 8, unitPriceCents: 2490 }],
      }),
    );
    await ds.query(
      `INSERT INTO order_events (order_id, to_status, origin, created_at) VALUES ($1, 'novo', 'demo', $2)`,
      [saved.id, saved.createdAt],
    );

    await new DemoService(ds).tick();

    const { status, events } = await orders.history(saved.id);
    expect(status).toBe('entregue');
    expect(events.map((e) => [e.toStatus, e.origin, e.createdAt])).toEqual([
      ['novo', 'demo', saved.createdAt.toISOString()],
      ['preparando', 'demo', saved.autoStartAt!.toISOString()],
      ['pronto', 'demo', saved.autoReadyAt!.toISOString()],
      ['entregue', 'demo', saved.autoDeliverAt!.toISOString()],
    ]);
  });

  it('a migration monta o histórico dos pedidos que já existiam', async () => {
    const order = await newOrder();
    await orders.updateStatus(order.id, 'preparando');
    const before = await orders.get(order.id);

    // Apaga o histórico e roda o preenchimento da migration, como num banco que já tinha pedidos.
    await ds.query(`TRUNCATE order_events`);
    await ds.query(BACKFILL_ORDER_EVENTS_SQL);

    const { events } = await orders.history(order.id);
    expect(events.map((e) => [e.fromStatus, e.toStatus, e.origin, e.createdAt])).toEqual([
      [null, 'novo', 'app', before.createdAt],
      ['novo', 'preparando', 'app', before.startedAt],
    ]);
  });

  it('pedidos gerados pela demo têm histórico coerente com os horários do pedido', async () => {
    // Dia "anterior": força o reset diário, que gera algumas horas de pedidos de uma vez.
    await ds.query(`UPDATE demo_state SET seed_date = '2000-01-01' WHERE id = 1`);
    await new DemoService(ds).tick();

    const [{ mismatched, total }] = await ds.query(`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE
               (SELECT count(*) FROM order_events e WHERE e.order_id = o.id)
               <> 1 + (o.started_at IS NOT NULL)::int + (o.ready_at IS NOT NULL)::int + (o.delivered_at IS NOT NULL)::int
               OR NOT EXISTS (SELECT 1 FROM order_events e
                               WHERE e.order_id = o.id AND e.to_status = o.status)
             )::int AS mismatched
        FROM orders o`);
    expect(total).toBeGreaterThan(10);
    expect(mismatched).toBe(0);
  });
});
