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
    expect(paid).toMatchObject({ status: 'paga', subtotalCents: subtotal, totalCents: subtotal });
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

  it('o reset diário da demo cria mesas ocupadas e contas pagas, sem duas contas ativas na mesma mesa', async () => {
    await ds.query(`UPDATE demo_state SET seed_date = '2000-01-01', next_order_at = NULL WHERE id = 1`);
    await new DemoService(ds).tick(new Date());

    const { tables } = await accounts.tables();
    const busy = tables.filter((t) => t.status !== 'livre');
    expect(busy.length).toBeGreaterThanOrEqual(3);
    const [{ paid }] = await ds.query(`SELECT count(*)::int AS paid FROM accounts WHERE status = 'paga'`);
    expect(paid).toBeGreaterThan(20);
    // Todo pedido da demo tem conta e preço.
    const [{ loose }] = await ds.query(
      `SELECT count(*)::int AS loose FROM orders o JOIN order_items i ON i.order_id = o.id WHERE o.account_id IS NULL OR i.unit_price_cents IS NULL`,
    );
    expect(loose).toBe(0);
    // Conta paga: pagamentos somam o total.
    const mismatched = await ds.query(
      `SELECT a.id FROM accounts a LEFT JOIN account_payments p ON p.account_id = a.id
        WHERE a.status = 'paga' GROUP BY a.id, a.total_cents HAVING COALESCE(sum(p.amount_cents), 0) <> a.total_cents`,
    );
    expect(mismatched).toEqual([]);
    expect((await reports.summary()).billing.accounts).toBe(paid);
  });
});
