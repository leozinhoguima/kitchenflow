import { ConflictException, NotFoundException } from '@nestjs/common';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Order } from '../src/database/entities/order.entity.js';
import { DemoService } from '../src/demo/demo.service.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { ReportsService } from '../src/reports/reports.controller.js';
import { menuIdByKey, openTestDb, resetTestData } from './support/test-db.js';

// Testes contra o Postgres do docker-compose (npm run db:up). Sem banco no ar, são pulados.
const db = await openTestDb();

describe.skipIf(!db)('cancelamento de pedidos (integração com o banco)', () => {
  const ds = db!;
  const orders = new OrdersService(ds);
  const reports = new ReportsService(ds);

  beforeEach(() => resetTestData(ds));
  afterAll(() => ds?.destroy());

  const newOrder = async (key = 'batata', quantity = 1) =>
    orders.create({ tableNumber: 9, items: [{ menuItemId: await menuIdByKey(ds, key), quantity }] });

  it('cancela um pedido novo, guarda a justificativa e registra no histórico', async () => {
    const order = await newOrder();
    const cancelled = await orders.cancel(order.id, 'Cliente desistiu');

    expect(cancelled.status).toBe('cancelado');
    expect(cancelled.cancelReason).toBe('Cliente desistiu');
    expect(cancelled.cancelledAt).not.toBeNull();

    const { events } = await orders.history(order.id);
    expect(events.at(-1)).toMatchObject({
      fromStatus: 'novo',
      toStatus: 'cancelado',
      reason: 'Cliente desistiu',
      origin: 'app',
      createdAt: cancelled.cancelledAt,
    });
  });

  it('cancela um pedido em preparo', async () => {
    const order = await newOrder();
    await orders.updateStatus(order.id, 'preparando');
    expect((await orders.cancel(order.id, 'Faltou ingrediente')).status).toBe('cancelado');
    expect((await orders.history(order.id)).events.map((e) => e.toStatus)).toEqual(['novo', 'preparando', 'cancelado']);
  });

  it.each([
    ['pronto', ['preparando', 'pronto'], /pronto/],
    ['entregue', ['preparando', 'pronto', 'entregue'], /entregue/],
  ] as const)('não cancela pedido %s', async (_label, steps, message) => {
    const order = await newOrder();
    for (const s of steps) await orders.updateStatus(order.id, s);
    const before = (await orders.history(order.id)).events.length;

    await expect(orders.cancel(order.id, 'Tentativa inválida')).rejects.toThrow(message);
    await expect(orders.cancel(order.id, 'Tentativa inválida')).rejects.toBeInstanceOf(ConflictException);
    expect((await orders.history(order.id)).events).toHaveLength(before);
    expect((await orders.get(order.id)).cancelReason).toBeNull();
  });

  it('não cancela duas vezes nem avança um pedido cancelado', async () => {
    const order = await newOrder();
    await orders.cancel(order.id, 'Cliente desistiu');
    await expect(orders.cancel(order.id, 'De novo, por engano')).rejects.toThrow('já foi cancelado');
    await expect(orders.updateStatus(order.id, 'preparando')).rejects.toThrow('já foi cancelado');
    expect((await orders.history(order.id)).events).toHaveLength(2);
  });

  it('cancelar e avançar ao mesmo tempo: só uma das duas mudanças vale', async () => {
    const order = await newOrder();
    const results = await Promise.allSettled([
      orders.cancel(order.id, 'Cliente desistiu'),
      orders.updateStatus(order.id, 'preparando'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const final = await orders.get(order.id);
    const { events } = await orders.history(order.id);
    expect(events).toHaveLength(2);
    expect(events.at(-1)!.toStatus).toBe(final.status);
  });

  it('pedido inexistente devolve 404', async () => {
    await expect(orders.cancel('00000000-0000-4000-8000-000000000000', 'Cliente desistiu')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('o banco recusa um pedido cancelado sem justificativa', async () => {
    const order = await newOrder();
    await expect(
      ds.query(`UPDATE orders SET status = 'cancelado', cancelled_at = now() WHERE id = $1`, [order.id]),
    ).rejects.toThrow(/CHK_orders_cancel/);
  });

  it('a fila padrão esconde os cancelados; status=cancelado lista os mais recentes', async () => {
    const keep = await newOrder();
    const gone = await newOrder();
    await orders.cancel(gone.id, 'Cliente desistiu');

    expect((await orders.list()).orders.map((o) => o.id)).toEqual([keep.id]);
    const cancelled = await orders.list(['cancelado']);
    expect(cancelled.orders.map((o) => o.id)).toEqual([gone.id]);
    expect(cancelled.orders[0].cancelReason).toBe('Cliente desistiu');
  });

  it('a cozinha virtual não mexe em pedido da demo cancelado', async () => {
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
    await orders.cancel(saved.id, 'Cliente desistiu');
    await new DemoService(ds).tick();
    expect((await orders.get(saved.id)).status).toBe('cancelado');
  });

  it('relatórios: cancelados ficam fora das contas e aparecem à parte', async () => {
    const kept = await newOrder('batata', 2);
    await orders.updateStatus(kept.id, 'preparando');
    await orders.updateStatus(kept.id, 'pronto');
    const gone = await newOrder('picanha', 5);
    await orders.cancel(gone.id, 'Cliente desistiu');

    const r = await reports.summary();
    expect(r.totals).toMatchObject({ orders: 1, cancelled: 1, finished: 1, active: 1 });
    expect(r.topItems.map((i) => i.name)).not.toContain('Picanha na Chapa');
    expect(r.ordersPerHour.reduce((n, h) => n + h.orders, 0)).toBe(1);
  });
});
