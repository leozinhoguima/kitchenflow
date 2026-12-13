import { ConflictException, NotFoundException } from '@nestjs/common';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MenuItem } from '../src/database/entities/menu-item.entity.js';
import { DemoService } from '../src/demo/demo.service.js';
import { MenuService } from '../src/menu/menu.service.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { menuIdByKey, openTestDb, resetTestData } from './support/test-db.js';

// Testes contra o Postgres do docker-compose (npm run db:up). Sem banco no ar, são pulados.
const db = await openTestDb();

describe.skipIf(!db)('disponibilidade do cardápio (integração com o banco)', () => {
  const ds = db!;
  const menu = new MenuService(ds.getRepository(MenuItem));
  const orders = new OrdersService(ds);

  beforeEach(() => resetTestData(ds));
  afterAll(() => ds?.destroy());

  const count = async (table: 'orders' | 'order_events') =>
    (await ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;

  it('marca como esgotado e reativa; a lista continua mostrando o item', async () => {
    const id = await menuIdByKey(ds, 'batata');
    expect((await menu.setAvailability(id, false)).available).toBe(false);
    expect((await menu.list()).find((m) => m.id === id)?.available).toBe(false);

    expect((await menu.setAvailability(id, true)).available).toBe(true);
    expect((await menu.list()).every((m) => m.available)).toBe(true);
  });

  it('repetir o mesmo valor não dá erro', async () => {
    const id = await menuIdByKey(ds, 'batata');
    await menu.setAvailability(id, false);
    expect((await menu.setAvailability(id, false)).available).toBe(false);
  });

  it('item inexistente ou fora do cardápio devolve 404', async () => {
    await expect(menu.setAvailability('00000000-0000-4000-8000-000000000000', false)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const id = await menuIdByKey(ds, 'misto');
    await ds.query(`UPDATE menu_items SET active = false WHERE id = $1`, [id]);
    await expect(menu.setAvailability(id, true)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('recusa pedido novo com item esgotado, dizendo qual, e não grava nada', async () => {
    const batata = await menuIdByKey(ds, 'batata');
    const picanha = await menuIdByKey(ds, 'picanha');
    const suco = await menuIdByKey(ds, 'laranja');
    await menu.setAvailability(batata, false);
    await menu.setAvailability(picanha, false);

    const attempt = orders.create({
      tableNumber: 2,
      items: [
        { menuItemId: suco, quantity: 1 },
        { menuItemId: batata, quantity: 1 },
        { menuItemId: picanha, quantity: 1 },
      ],
    });
    await expect(attempt).rejects.toBeInstanceOf(ConflictException);
    await expect(attempt).rejects.toThrow(/Itens esgotados: .*Batata Frita/);
    await expect(attempt).rejects.toThrow(/Picanha na Chapa/);
    expect(await count('orders')).toBe(0);
    expect(await count('order_events')).toBe(0);
  });

  it('depois de reativado, o item volta a entrar em pedidos', async () => {
    const batata = await menuIdByKey(ds, 'batata');
    await menu.setAvailability(batata, false);
    await menu.setAvailability(batata, true);
    const order = await orders.create({ tableNumber: 2, items: [{ menuItemId: batata, quantity: 1 }] });
    expect(order.items[0].menuItemId).toBe(batata);
  });

  it('pedidos que já estão na cozinha não mudam quando o item esgota', async () => {
    const batata = await menuIdByKey(ds, 'batata');
    const order = await orders.create({ tableNumber: 2, items: [{ menuItemId: batata, quantity: 1 }] });
    await menu.setAvailability(batata, false);
    const after = await orders.updateStatus(order.id, 'preparando');
    expect(after.items.map((i) => i.menuItemId)).toEqual([batata]);
  });

  it('a demonstração não gera pedidos com item esgotado', async () => {
    const batata = await menuIdByKey(ds, 'batata');
    await menu.setAvailability(batata, false);
    // Faz "chegar" uma hora de pedidos automáticos de uma vez.
    await ds.query(`UPDATE demo_state SET next_order_at = now() - interval '1 hour' WHERE id = 1`);
    await new DemoService(ds).tick();

    const [{ total, withBatata, empty }] = await ds.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.menu_item_id = $1))::int AS "withBatata",
              count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id))::int AS empty
         FROM orders o`,
      [batata],
    );
    expect(total).toBeGreaterThan(20);
    expect(withBatata).toBe(0);
    expect(empty).toBe(0);
    // O tempo-alvo de cada pedido continua sendo o maior entre os itens que ficaram.
    const [{ wrongTarget }] = await ds.query(`
      SELECT count(*)::int AS "wrongTarget" FROM orders o
       WHERE o.target_minutes <> (SELECT max(target_minutes) FROM order_items i WHERE i.order_id = o.id)`);
    expect(wrongTarget).toBe(0);
  });
});
