import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { REALTIME_EVENTS, SOCKET_PATH, type RealtimeEventName, type RealtimeEventPayloads } from '@kitchenflow/shared';
import { Server } from 'socket.io';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MenuItem } from '../src/database/entities/menu-item.entity.js';
import { DemoService } from '../src/demo/demo.service.js';
import { MenuService } from '../src/menu/menu.service.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { RealtimeService } from '../src/realtime/realtime.service.js';
import { menuIdByKey, openTestDb, resetTestData } from './support/test-db.js';

// Testes contra o Postgres do docker-compose (npm run db:up). Sem banco no ar, são pulados.
const db = await openTestDb();

describe.skipIf(!db)('tempo real: avisos via Socket.IO (integração)', () => {
  const ds = db!;
  const realtime = new RealtimeService();
  const orders = new OrdersService(ds, realtime);
  const menu = new MenuService(ds.getRepository(MenuItem), realtime);
  let server: Server;
  let url: string;
  let client: Socket;
  /** Eventos recebidos pelo cliente, na ordem. */
  let received: { event: string; payload: unknown }[] = [];

  beforeAll(async () => {
    const http = createServer();
    server = new Server(http, { path: SOCKET_PATH, transports: ['websocket'] });
    realtime.attach(server);
    await new Promise<void>((resolve) => http.listen(0, resolve));
    url = `http://localhost:${(http.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await server?.close();
    await ds?.destroy();
  });

  beforeEach(async () => {
    await resetTestData(ds);
    received = [];
    client = io(url, { path: SOCKET_PATH, transports: ['websocket'], forceNew: true });
    client.onAny((event: string, payload: unknown) => received.push({ event, payload }));
    await new Promise<void>((resolve) => client.once('connect', () => resolve()));
  });
  afterEach(() => {
    client.disconnect();
  });

  /** Espera o cliente receber `count` eventos com esse nome (ou falha depois de 2 s). */
  async function waitFor<E extends RealtimeEventName>(event: E, count = 1): Promise<RealtimeEventPayloads[E][]> {
    const deadline = Date.now() + 2_000;
    for (;;) {
      const matches = received.filter((r) => r.event === event).map((r) => r.payload as RealtimeEventPayloads[E]);
      if (matches.length >= count) return matches;
      if (Date.now() > deadline) throw new Error(`não chegou ${event} (recebidos: ${received.map((r) => r.event).join(', ')})`);
      await new Promise((r) => setTimeout(r, 10));
    }
  }
  /** Dá tempo para um evento indesejado chegar, se fosse chegar. */
  const settle = () => new Promise((r) => setTimeout(r, 150));

  const newOrder = async () =>
    orders.create({ tableNumber: 12, items: [{ menuItemId: await menuIdByKey(ds, 'batata'), quantity: 1 }] });

  it('avisa quando um pedido é lançado', async () => {
    const order = await newOrder();
    const [event] = await waitFor(REALTIME_EVENTS.orderCreated);
    expect(event).toEqual({ orderId: order.id, number: order.number, tableNumber: 12, source: 'salao' });
  });

  it('avisa cada mudança de status e o cancelamento, na ordem', async () => {
    const order = await newOrder();
    await orders.updateStatus(order.id, 'preparando');
    await orders.cancel(order.id, 'Cliente desistiu');
    const events = await waitFor(REALTIME_EVENTS.orderUpdated, 2);
    expect(events.map((e) => e.status)).toEqual(['preparando', 'cancelado']);
  });

  it('não avisa quando a operação é recusada', async () => {
    const order = await newOrder();
    await waitFor(REALTIME_EVENTS.orderCreated);
    await expect(orders.updateStatus(order.id, 'entregue')).rejects.toThrow();
    await expect(orders.cancel('00000000-0000-4000-8000-000000000000', 'Cliente desistiu')).rejects.toThrow();
    await settle();
    // Só os avisos do pedido lançado (o pedido e a mesa que ficou ocupada); nada das operações recusadas.
    expect(received.map((r) => r.event)).toEqual([REALTIME_EVENTS.orderCreated, REALTIME_EVENTS.tablesChanged]);
  });

  it('avisa quando um item esgota ou volta', async () => {
    const id = await menuIdByKey(ds, 'batata');
    await menu.setAvailability(id, false);
    await menu.setAvailability(id, true);
    const events = await waitFor(REALTIME_EVENTS.menuUpdated, 2);
    expect(events).toEqual([
      { itemId: id, available: false },
      { itemId: id, available: true },
    ]);
  });

  it('a demonstração avisa uma vez por rodada, só quando algo mudou', async () => {
    const demo = new DemoService(ds, realtime);
    await demo.tick(); // demo em dia (resetTestData): nada a fazer
    await settle();
    expect(received).toEqual([]);

    await ds.query(`UPDATE demo_state SET next_order_at = now() - interval '30 minutes' WHERE id = 1`);
    await new DemoService(ds, realtime).tick();
    const [change] = await waitFor(REALTIME_EVENTS.ordersChanged);
    expect(change.created).toBeGreaterThan(5);
    expect(change.advanced).toBeGreaterThan(0);
    await settle();
    expect(received.filter((r) => r.event === REALTIME_EVENTS.ordersChanged)).toHaveLength(1);
  });

  it('todos os aparelhos conectados recebem o aviso', async () => {
    const second = io(url, { path: SOCKET_PATH, transports: ['websocket'], forceNew: true });
    try {
      await new Promise<void>((resolve) => second.once('connect', () => resolve()));
      const got = new Promise((resolve) => second.once(REALTIME_EVENTS.orderCreated, resolve));
      await newOrder();
      await expect(got).resolves.toMatchObject({ tableNumber: 12 });
    } finally {
      second.disconnect();
    }
  });

  it('sem servidor Socket.IO (como na Vercel), as operações funcionam normalmente', async () => {
    const plain = new OrdersService(ds, new RealtimeService());
    const order = await plain.create({ tableNumber: 1, items: [{ menuItemId: await menuIdByKey(ds, 'batata'), quantity: 1 }] });
    expect((await plain.updateStatus(order.id, 'preparando')).status).toBe('preparando');
  });
});
