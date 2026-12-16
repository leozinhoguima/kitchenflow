import { describe, expect, it } from 'vitest';
import { billSubtotal, computeBill, paymentProgress, splitEvenly, tableStatusOf, TABLE_COUNT } from '@kitchenflow/shared';
import { DemoFloor, type FloorAccount } from '../src/demo/floor.js';
import { accountDelays, planPayment } from '../src/demo/planner.js';

describe('cálculo da conta', () => {
  const orders = [
    { status: 'entregue' as const, items: [{ quantity: 2, unitPriceCents: 3890 }, { quantity: 1, unitPriceCents: 2490 }] },
    { status: 'cancelado' as const, items: [{ quantity: 1, unitPriceCents: 7990 }] },
    { status: 'novo' as const, items: [{ quantity: 3, unitPriceCents: 900 }] },
  ];

  it('soma o consumo sem os pedidos cancelados', () => {
    expect(billSubtotal(orders)).toBe(2 * 3890 + 2490 + 3 * 900);
  });

  it('cobra 10% de serviço sobre o consumo', () => {
    expect(computeBill({ subtotalCents: 10000, serviceFee: true })).toEqual({
      subtotalCents: 10000,
      discountCents: 0,
      serviceCents: 1000,
      totalCents: 11000,
    });
    expect(computeBill({ subtotalCents: 10000, serviceFee: false }).totalCents).toBe(10000);
  });

  it('tira o desconto antes de calcular o serviço (em R$ e em %)', () => {
    expect(computeBill({ subtotalCents: 10000, serviceFee: true, discount: { type: 'valor', value: 2000 } })).toMatchObject({
      discountCents: 2000,
      serviceCents: 800,
      totalCents: 8800,
    });
    expect(computeBill({ subtotalCents: 10000, serviceFee: true, discount: { type: 'percentual', value: 15 } })).toMatchObject({
      discountCents: 1500,
      serviceCents: 850,
      totalCents: 9350,
    });
  });

  it('o desconto nunca passa do consumo', () => {
    expect(computeBill({ subtotalCents: 1000, serviceFee: true, discount: { type: 'valor', value: 5000 } }).totalCents).toBe(0);
  });

  it('arredonda o serviço para o centavo', () => {
    expect(computeBill({ subtotalCents: 3895, serviceFee: true }).serviceCents).toBe(390);
  });

  it('divide igualmente, com os centavos que sobram nas primeiras pessoas', () => {
    expect(splitEvenly(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitEvenly(10000, 3).reduce((a, b) => a + b, 0)).toBe(10000);
    expect(splitEvenly(500, 0)).toEqual([500]);
  });

  it('mostra quanto já foi pago e quanto falta', () => {
    expect(paymentProgress(11000, [{ amountCents: 5500 }])).toEqual({ paidCents: 5500, remainingCents: 5500 });
    expect(paymentProgress(11000, [{ amountCents: 5500 }, { amountCents: 5500 }]).remainingCents).toBe(0);
  });

  it('status da mesa a partir da conta', () => {
    expect(tableStatusOf(null)).toBe('livre');
    expect(tableStatusOf({ status: 'aberta' })).toBe('ocupada');
    expect(tableStatusOf({ status: 'fechando' })).toBe('fechando');
    expect(tableStatusOf({ status: 'paga' })).toBe('livre');
  });
});

describe('pagamento das contas da demo', () => {
  const day = '2026-12-15';
  const opened = new Date('2026-12-15T15:00:00Z');

  it('é sempre igual para a mesma conta', () => {
    expect(planPayment(day, 7, opened, 12345)).toEqual(planPayment(day, 7, opened, 12345));
  });

  it('os pagamentos cobrem exatamente o total, com troco correto no dinheiro', () => {
    for (let i = 0; i < 300; i++) {
      const subtotal = 1500 + i * 137;
      const at = new Date(opened.getTime() + i * 60_000);
      const plan = planPayment(day, (i % 30) + 1, at, subtotal);
      const { totalCents } = computeBill({ subtotalCents: subtotal, serviceFee: plan.serviceFee, discount: plan.discount });
      expect(plan.payments.reduce((s, p) => s + p.amountCents, 0)).toBe(totalCents);
      for (const p of plan.payments) {
        if (p.method === 'dinheiro') expect(p.changeCents).toBe(p.receivedCents! - p.amountCents);
        else expect(p.receivedCents).toBeNull();
        expect(p.amountCents).toBeGreaterThan(0);
      }
      if (plan.discount) expect(plan.discount.reason.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('pede a conta 2 a 5 min depois da última entrega e paga 2 a 4 min depois', () => {
    const { billAfterMs, payAfterMs } = accountDelays(day, 3, opened);
    expect(billAfterMs).toBeGreaterThanOrEqual(120_000);
    expect(billAfterMs).toBeLessThanOrEqual(300_000);
    expect(payAfterMs).toBeGreaterThanOrEqual(120_000);
    expect(payAfterMs).toBeLessThanOrEqual(240_000);
  });
});

describe('salão da demo (mesas e contas)', () => {
  const day = '2026-12-15';
  const t0 = new Date('2026-12-15T15:00:00Z').getTime();
  const at = (min: number) => new Date(t0 + min * 60_000);
  const order = (min: number, table = 5, deliverAfterMin = 20) => ({
    createdAt: at(min),
    autoDeliverAt: at(min + deliverAfterMin),
    preferredTable: table,
    subtotalCents: 5000,
  });

  it('abre conta na mesa sorteada se ela estiver livre', () => {
    const floor = new DemoFloor(day, []);
    const id = floor.place(order(0, 12));
    expect(floor.changes).toHaveLength(1);
    expect(floor.changes[0]).toMatchObject({ id, tableNumber: 12, status: 'aberta', source: 'demo', subtotalCents: 5000 });
  });

  it('pede a conta, paga e libera a mesa no horário planejado', () => {
    const floor = new DemoFloor(day, []);
    floor.place(order(0, 12));
    const account = floor.changes[0];
    floor.advanceTo(new Date(account.autoBillAt!.getTime()));
    expect(account.status).toBe('fechando');
    floor.advanceTo(new Date(account.autoCloseAt!.getTime()));
    expect(account.status).toBe('paga');
    expect(account.payment!.totalCents).toBeGreaterThan(0);
    expect(account.closedAt).toEqual(account.autoCloseAt);
  });

  it('não fecha conta com pedido do Salão ainda na cozinha (adia o pagamento)', () => {
    const manual: FloorAccount = {
      id: 'a1',
      tableNumber: 3,
      status: 'fechando',
      source: 'demo',
      openedAt: at(0),
      billRequestedAt: at(25),
      closedAt: null,
      autoBillAt: at(25),
      autoCloseAt: at(28),
      subtotalCents: 4000,
      lastDeliverAt: at(20),
      activeUntil: null,
      manualActive: true,
      isNew: false,
      dirty: false,
      payment: null,
    };
    const floor = new DemoFloor(day, [manual]);
    floor.advanceTo(at(30));
    expect(manual.status).toBe('fechando');
    expect(manual.autoCloseAt!.getTime()).toBe(at(32).getTime());
  });

  it('nunca entra em conta do Salão nem em mesa fechando, e nunca abre duas contas na mesma mesa', () => {
    const salon: FloorAccount = {
      id: 's1',
      tableNumber: 5,
      status: 'aberta',
      source: 'salao',
      openedAt: at(0),
      billRequestedAt: null,
      closedAt: null,
      autoBillAt: null,
      autoCloseAt: null,
      subtotalCents: 1000,
      lastDeliverAt: null,
      activeUntil: null,
      manualActive: true,
      isNew: false,
      dirty: false,
      payment: null,
    };
    const floor = new DemoFloor(day, [salon]);
    for (let i = 0; i < 400; i++) floor.place(order(i * 1.3, (i % 30) + 1));
    expect(salon.dirty).toBe(false);
    // Em qualquer instante, no máximo uma conta ativa por mesa: confere pelas contas da simulação.
    const demo = floor.changes.filter((a) => a.source === 'demo');
    for (const a of demo) {
      const end = a.closedAt?.getTime() ?? Infinity;
      const overlapping = demo.filter(
        (b) => b !== a && b.tableNumber === a.tableNumber && b.openedAt.getTime() < end && (b.closedAt?.getTime() ?? Infinity) > a.openedAt.getTime(),
      );
      expect(overlapping).toEqual([]);
      expect(a.tableNumber).not.toBe(5);
    }
  });

  it('mantém o salão movimentado sem lotar: algumas mesas ocupadas e muitas contas pagas', () => {
    const floor = new DemoFloor(day, []);
    // Um pedido a cada ~80 s durante 3 h, como no reset diário.
    for (let i = 0; i < 135; i++) floor.place(order(i * 1.33, (i * 7) % TABLE_COUNT + 1, 12 + (i % 10)));
    floor.advanceTo(at(180));
    const active = floor.changes.filter((a) => a.status !== 'paga');
    const paid = floor.changes.filter((a) => a.status === 'paga');
    expect(active.length).toBeGreaterThanOrEqual(3);
    expect(active.length).toBeLessThanOrEqual(20);
    expect(paid.length).toBeGreaterThan(30);
  });
});
