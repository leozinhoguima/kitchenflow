import { BadRequestException, ConflictException } from '@nestjs/common';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountsService } from '../src/accounts/accounts.service.js';
import type { PayAccountDto } from '../src/accounts/dto.js';
import { DemoService } from '../src/demo/demo.service.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { ReportsService } from '../src/reports/reports.controller.js';
import { menuIdByKey, openTestDb, resetTestData } from './support/test-db.js';

// Testes contra o Postgres do docker-compose (npm run db:up). Sem banco no ar, são pulados.
const db = await openTestDb();

describe.skipIf(!db)('contas das mesas (integração com o banco)', () => {
  const ds = db!;
  const orders = new OrdersService(ds);
  const accounts = new AccountsService(ds);
  const reports = new ReportsService(ds);

  beforeEach(() => resetTestData(ds));
  afterAll(() => ds?.destroy());

  /** Preços do cardápio da demo: hambúrguer R$ 38,90, batata R$ 24,90, refri. */
  const order = async (tableNumber: number, items: [key: string, quantity: number][]) =>
    orders.create({
      tableNumber,
      items: await Promise.all(items.map(async ([key, quantity]) => ({ menuItemId: await menuIdByKey(ds, key), quantity }))),
    });
  const price = async (key: string) =>
    (await ds.query(`SELECT price_cents FROM menu_items WHERE key = $1`, [key]))[0].price_cents as number;
  const table = async (n: number) => (await accounts.tables()).tables[n - 1];
  const pay = (id: string, body: Partial<PayAccountDto>) =>
    accounts.pay(id, { serviceFee: true, payments: [], ...body } as PayAccountDto);
  /** Leva o pedido até "entregue", passo a passo, como a cozinha e o garçom fariam. */
  const deliver = async (id: string) => {
    await orders.updateStatus(id, 'preparando');
    await orders.updateStatus(id, 'pronto');
    return orders.updateStatus(id, 'entregue');
  };
  const accountRow = async (id: string) =>
    (await ds.query(`SELECT status, closed_at, released_at FROM accounts WHERE id = $1`, [id]))[0] as {
      status: string;
      closed_at: Date | null;
      released_at: Date | null;
    };

  it('dois pedidos na mesa 5 entram na mesma conta, com o consumo somado, e a mesa fica ocupada', async () => {
    const first = await order(5, [['hamburguer', 2]]);
    const second = await order(5, [['batata', 1]]);
    expect(first.accountId).not.toBeNull();
    expect(second.accountId).toBe(first.accountId);

    const expected = 2 * (await price('hamburguer')) + (await price('batata'));
    const { account } = await accounts.tableAccount(5);
    expect(account!.orders.map((o) => o.id)).toEqual([first.id, second.id]);
    expect(account!.subtotalCents).toBe(expected);
    expect(account!.orders[0].items[0].unitPriceCents).toBe(await price('hamburguer'));

    expect(await table(5)).toMatchObject({ status: 'ocupada', accountId: first.accountId, subtotalCents: expected, itemsInKitchen: 3 });
    expect((await table(6)).status).toBe('livre');
  });

  it('item cancelado não entra no consumo nem no total pago', async () => {
    const kept = await order(8, [['batata', 2]]);
    const cancelled = await order(8, [['picanha', 1]]);
    await orders.cancel(cancelled.id, 'Cliente desistiu');

    const subtotal = 2 * (await price('batata'));
    expect((await accounts.tableAccount(8)).account!.subtotalCents).toBe(subtotal);
    expect((await table(8)).subtotalCents).toBe(subtotal);

    const paid = await pay(kept.accountId!, { serviceFee: false, payments: [{ method: 'pix', amountCents: subtotal }] });
    // O pedido mantido ainda está na cozinha: a conta fica paga, aguardando a entrega.
    expect(paid).toMatchObject({ status: 'aguardando', subtotalCents: subtotal, totalCents: subtotal });
  });

  it('mesa fechando não aceita pedido novo até ser reaberta', async () => {
    const first = await order(3, [['refri', 1]]);
    const closing = await accounts.requestBill(first.accountId!);
    expect(closing.status).toBe('fechando');
    expect((await table(3)).status).toBe('fechando');

    await expect(order(3, [['batata', 1]])).rejects.toBeInstanceOf(ConflictException);
    await expect(order(3, [['batata', 1]])).rejects.toThrow(/fechando a conta/);
    await expect(accounts.requestBill(first.accountId!)).rejects.toBeInstanceOf(ConflictException);

    await accounts.reopen(first.accountId!);
    const again = await order(3, [['batata', 1]]);
    expect(again.accountId).toBe(first.accountId);
  });

  it('fecha com serviço de 10%, metade no Pix e metade em dinheiro com troco, libera a mesa e entra nos relatórios', async () => {
    const o = await order(5, [['hamburguer', 2], ['refri', 2]]);
    const subtotal = 2 * (await price('hamburguer')) + 2 * (await price('refri'));
    const total = Math.round(subtotal * 1.1);
    const half = Math.ceil(total / 2);
    await deliver(o.id);
    await accounts.requestBill(o.accountId!);

    const paid = await pay(o.accountId!, {
      serviceFee: true,
      payments: [
        { method: 'pix', amountCents: half },
        { method: 'dinheiro', amountCents: total - half, receivedCents: 10000 },
      ],
    });
    expect(paid).toMatchObject({ status: 'paga', serviceFee: true, subtotalCents: subtotal, serviceCents: total - subtotal, totalCents: total });
    expect(paid.closedAt).not.toBeNull();
    expect(paid.payments).toHaveLength(2);
    expect(paid.payments.find((p) => p.method === 'dinheiro')).toMatchObject({ receivedCents: 10000, changeCents: 10000 - (total - half) });

    expect(await table(5)).toMatchObject({ status: 'livre', accountId: null });
    expect((await accounts.tableAccount(5)).account).toBeNull();

    // Próximo pedido na mesa abre outra conta.
    const next = await order(5, [['batata', 1]]);
    expect(next.accountId).not.toBe(o.accountId);

    const { accounts: list } = await accounts.listPaid();
    expect(list[0]).toMatchObject({ id: o.accountId, tableNumber: 5, totalCents: total });
    expect(list[0].methods.sort()).toEqual(['dinheiro', 'pix']);

    const { billing } = await reports.summary();
    expect(billing).toMatchObject({ accounts: 1, revenueCents: total, avgTicketCents: total, serviceCents: total - subtotal, discountCents: 0 });
    expect(billing.byMethod.find((m) => m.method === 'pix')).toMatchObject({ amountCents: half, payments: 1 });
  });

  it('aplica desconto com motivo antes do serviço', async () => {
    const o = await order(10, [['picanha', 1]]);
    const subtotal = await price('picanha');
    const discount = 1000;
    const total = subtotal - discount + Math.round((subtotal - discount) * 0.1);
    const paid = await pay(o.accountId!, {
      discount: { type: 'valor', value: discount, reason: 'Cortesia da casa' },
      payments: [{ method: 'credito', amountCents: total }],
    });
    expect(paid).toMatchObject({ discountCents: discount, discountReason: 'Cortesia da casa', totalCents: total });
    expect((await reports.summary()).billing).toMatchObject({ discountCents: discount, discountedAccounts: 1 });
  });

  it('recusa pagamento que não cobre o total, desconto maior que o consumo e conta já paga', async () => {
    const o = await order(12, [['batata', 1]]);
    const subtotal = await price('batata');
    await expect(pay(o.accountId!, { serviceFee: false, payments: [{ method: 'pix', amountCents: subtotal - 1 }] })).rejects.toThrow(
      /Faltam R\$\s?0,01/,
    );
    await expect(
      pay(o.accountId!, {
        serviceFee: false,
        discount: { type: 'valor', value: subtotal + 1, reason: 'Cortesia da casa' },
        payments: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      pay(o.accountId!, { serviceFee: false, payments: [{ method: 'dinheiro', amountCents: subtotal, receivedCents: subtotal - 100 }] }),
    ).rejects.toThrow(/não cobre/);
    expect((await table(12)).status).toBe('ocupada');

    await pay(o.accountId!, { serviceFee: false, payments: [{ method: 'debito', amountCents: subtotal }] });
    await expect(pay(o.accountId!, { serviceFee: false, payments: [{ method: 'debito', amountCents: subtotal }] })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('lançar pedido numa mesa aberta pela demo faz a conta passar para o Salão', async () => {
    const [{ id }] = await ds.query(
      `INSERT INTO accounts (table_number, status, source, opened_at, auto_bill_at, auto_close_at)
       VALUES (20, 'aberta', 'demo', now(), now() + interval '1 hour', now() + interval '2 hours') RETURNING id`,
    );
    const o = await order(20, [['refri', 1]]);
    expect(o.accountId).toBe(id);
    const [row] = await ds.query(`SELECT source, auto_bill_at, auto_close_at FROM accounts WHERE id = $1`, [id]);
    expect(row).toMatchObject({ source: 'salao', auto_bill_at: null, auto_close_at: null });
  });

  describe('mesa paga aguardando a entrega', () => {
    it('pagar a mesa 12 com itens em preparo deixa a mesa aguardando; ela só fica livre quando o último pedido é entregue', async () => {
      const first = await order(12, [['hamburguer', 1]]);
      const second = await order(12, [['refri', 2]]);
      await deliver(first.id);
      await orders.updateStatus(second.id, 'preparando');
      const subtotal = (await price('hamburguer')) + 2 * (await price('refri'));

      const paid = await pay(first.accountId!, { serviceFee: false, payments: [{ method: 'pix', amountCents: subtotal }] });
      expect(paid).toMatchObject({ status: 'aguardando', totalCents: subtotal, releasedAt: null });
      expect(paid.closedAt).not.toBeNull();
      expect(await table(12)).toMatchObject({ status: 'aguardando', accountId: first.accountId, itemsInKitchen: 2 });

      // Nesse meio-tempo a mesa não aceita pedido nem reabre, e a conta não pode ser paga de novo.
      await expect(order(12, [['batata', 1]])).rejects.toBeInstanceOf(ConflictException);
      await expect(order(12, [['batata', 1]])).rejects.toThrow(/aguarda a entrega/);
      await expect(accounts.reopen(first.accountId!)).rejects.toBeInstanceOf(ConflictException);
      await expect(pay(first.accountId!, { serviceFee: false, payments: [{ method: 'pix', amountCents: subtotal }] })).rejects.toBeInstanceOf(
        ConflictException,
      );

      // Já entra no caixa do dia (pelo horário do pagamento).
      expect((await reports.summary()).billing).toMatchObject({ accounts: 1, revenueCents: subtotal });
      expect((await accounts.listPaid()).accounts.map((a) => a.id)).toEqual([first.accountId]);

      await orders.updateStatus(second.id, 'pronto');
      expect((await table(12)).status).toBe('aguardando');
      const delivered = await orders.updateStatus(second.id, 'entregue');

      const row = await accountRow(first.accountId!);
      expect(row.status).toBe('paga');
      expect(row.released_at!.getTime()).toBe(new Date(delivered.deliveredAt!).getTime());
      expect(await table(12)).toMatchObject({ status: 'livre', accountId: null });
      const next = await order(12, [['batata', 1]]);
      expect(next.accountId).not.toBe(first.accountId);
    });

    it('cancelar o último pedido pendente também libera a mesa', async () => {
      const kept = await order(14, [['batata', 1]]);
      const pending = await order(14, [['picanha', 1]]);
      await deliver(kept.id);
      const subtotal = await price('batata');
      await accounts.requestBill(kept.accountId!);
      // O pagamento cobre tudo, inclusive a picanha que ainda está na cozinha.
      const total = (await price('picanha')) + subtotal;
      const paid = await pay(kept.accountId!, { serviceFee: false, payments: [{ method: 'credito', amountCents: total }] });
      expect(paid.status).toBe('aguardando');

      await orders.cancel(pending.id, 'Cliente desistiu');
      expect((await accountRow(kept.accountId!)).status).toBe('paga');
      expect((await table(14)).status).toBe('livre');
    });

    it('pagar sem nada na cozinha libera a mesa na hora', async () => {
      const o = await order(15, [['refri', 1]]);
      await deliver(o.id);
      const subtotal = await price('refri');
      const paid = await pay(o.accountId!, { serviceFee: false, payments: [{ method: 'debito', amountCents: subtotal }] });
      expect(paid.status).toBe('paga');
      expect(paid.releasedAt).toBe(paid.closedAt);
      expect((await table(15)).status).toBe('livre');
    });

    it('a cozinha virtual entregando o último pedido também libera a mesa', async () => {
      const o = await order(16, [['batata', 1]]);
      const subtotal = await price('batata');
      await pay(o.accountId!, { serviceFee: false, payments: [{ method: 'pix', amountCents: subtotal }] });
      expect((await table(16)).status).toBe('aguardando');

      // Simula um pedido que a demo planejou (como os que ela assume depois de 15 min).
      const now = Date.now();
      await ds.query(
        `UPDATE orders SET auto_start_at = $2, auto_ready_at = $3, auto_deliver_at = $4 WHERE id = $1`,
        [o.id, new Date(now - 10 * 60_000), new Date(now - 6 * 60_000), new Date(now - 4 * 60_000)],
      );
      const demo = new DemoService(ds);
      await demo.tick(new Date(now));
      await new DemoService(ds).tick(new Date(now));
      await new DemoService(ds).tick(new Date(now));

      expect((await ds.query(`SELECT status FROM orders WHERE id = $1`, [o.id]))[0].status).toBe('entregue');
      expect((await accountRow(o.accountId!)).status).toBe('paga');
      expect((await table(16)).status).toBe('livre');
    });
  });

  it('o reset diário da demo cria mesas ocupadas e contas pagas, sem duas contas ativas na mesma mesa', async () => {
    await ds.query(`UPDATE demo_state SET seed_date = '2000-01-01', next_order_at = NULL WHERE id = 1`);
    await new DemoService(ds).tick(new Date());

    const { tables } = await accounts.tables();
    const busy = tables.filter((t) => t.status !== 'livre');
    expect(busy.length).toBeGreaterThanOrEqual(3);
    const [{ paid }] = await ds.query(`SELECT count(*)::int AS paid FROM accounts WHERE status IN ('aguardando','paga')`);
    expect(paid).toBeGreaterThan(20);
    // Todo pedido da demo tem conta e preço.
    const [{ loose }] = await ds.query(
      `SELECT count(*)::int AS loose FROM orders o JOIN order_items i ON i.order_id = o.id WHERE o.account_id IS NULL OR i.unit_price_cents IS NULL`,
    );
    expect(loose).toBe(0);
    // Conta paga: pagamentos somam o total.
    const mismatched = await ds.query(
      `SELECT a.id FROM accounts a LEFT JOIN account_payments p ON p.account_id = a.id
        WHERE a.status IN ('aguardando','paga') GROUP BY a.id, a.total_cents HAVING COALESCE(sum(p.amount_cents), 0) <> a.total_cents`,
    );
    expect(mismatched).toEqual([]);
    expect((await reports.summary()).billing.accounts).toBe(paid);
  });
});
