import { randomUUID } from 'node:crypto';
import { computeBill, TABLE_COUNT, type AccountStatus, type OrderSource } from '@kitchenflow/shared';
import { accountDelays, planPayment, tableRoll, type PlannedPayment } from './planner.js';

/**
 * Salão da demonstração (lógica pura, sem banco): decide em que mesa cada pedido da demo entra
 * e quando as contas da demo pedem a conta e são pagas.
 *
 * Carrega as contas ativas do banco, processa os pedidos em ordem de horário e devolve o que mudou,
 * para gravar tudo de uma vez (no reset diário são 3 h de pedidos).
 */

/** Pagamento adiado quando ainda há pedido da conta na cozinha (alguém mexeu fora do plano). */
export const PAY_RETRY_MS = 2 * 60 * 1000;

export interface FloorAccount {
  id: string;
  tableNumber: number;
  status: AccountStatus;
  source: OrderSource;
  openedAt: Date;
  billRequestedAt: Date | null;
  closedAt: Date | null;
  autoBillAt: Date | null;
  autoCloseAt: Date | null;
  /** Consumo sem os cancelados. */
  subtotalCents: number;
  /** Maior horário de entrega planejado entre os pedidos da conta. */
  lastDeliverAt: Date | null;
  /** Maior entrega planejada entre os pedidos da conta que ainda estão na cozinha. */
  activeUntil: Date | null;
  /** Há pedido do Salão ainda na cozinha (a demo não fecha a conta). */
  manualActive: boolean;
  /** Criada nesta rodada (precisa de INSERT) ou alterada (precisa de UPDATE). */
  isNew: boolean;
  dirty: boolean;
  payment: (PlannedPayment & ReturnType<typeof computeBill>) | null;
}

export interface FloorOrder {
  createdAt: Date;
  autoDeliverAt: Date;
  /** Mesa sorteada pelo planejador: usada se estiver livre. */
  preferredTable: number;
  subtotalCents: number;
}

export class DemoFloor {
  private readonly accounts: FloorAccount[];

  constructor(
    private readonly day: string,
    active: FloorAccount[],
  ) {
    this.accounts = [...active];
  }

  /** Contas que precisam ser gravadas (novas ou alteradas). */
  get changes(): FloorAccount[] {
    return this.accounts.filter((a) => a.isNew || a.dirty);
  }

  /** Depois de gravar: as próximas mudanças partem do que já está no banco. */
  markSaved(): void {
    for (const a of this.accounts) {
      a.isNew = false;
      a.dirty = false;
      a.payment = null;
    }
  }

  private active(): FloorAccount[] {
    return this.accounts.filter((a) => a.status !== 'paga');
  }

  /** Leva as contas da demo até `at`: pedem a conta e pagam no horário planejado. */
  advanceTo(at: Date): void {
    for (const a of this.active()) {
      if (a.source !== 'demo') continue;
      if (a.status === 'aberta' && a.autoBillAt && a.autoBillAt <= at) {
        a.status = 'fechando';
        a.billRequestedAt = a.autoBillAt;
        a.dirty = true;
      }
      if (a.status === 'fechando' && a.autoCloseAt && a.autoCloseAt <= at) {
        // Pedido que ainda vai ficar na cozinha depois de `at` segura o pagamento.
        if (a.manualActive || (a.activeUntil && a.activeUntil > at)) {
          a.autoCloseAt = new Date(at.getTime() + PAY_RETRY_MS);
        } else {
          const plan = planPayment(this.day, a.tableNumber, a.openedAt, a.subtotalCents);
          a.payment = { ...plan, ...computeBill({ subtotalCents: a.subtotalCents, serviceFee: plan.serviceFee, discount: plan.discount }) };
          a.status = 'paga';
          a.closedAt = a.autoCloseAt;
        }
        a.dirty = true;
      }
    }
  }

  /**
   * Escolhe a conta do pedido que chega em `order.createdAt` (abre uma se precisar).
   * Devolve o id da conta, ou null se não houver mesa livre nem conta da demo aberta.
   */
  place(order: FloorOrder): string | null {
    const at = order.createdAt;
    this.advanceTo(at);
    const active = this.active();
    // Só entra em conta aberta pela demo e que ainda não pediu a conta.
    const joinable = active.filter((a) => a.source === 'demo' && a.status === 'aberta').sort((x, y) => x.tableNumber - y.tableNumber);
    const busy = new Set(active.map((a) => a.tableNumber));
    const free = Array.from({ length: TABLE_COUNT }, (_, i) => i + 1).filter((t) => !busy.has(t));
    const roll = tableRoll(this.day, at);

    let account: FloorAccount;
    if (joinable.length && (roll.join || free.length === 0)) {
      account = joinable[Math.floor(roll.pick * joinable.length)];
    } else if (free.length) {
      const table = free.includes(order.preferredTable) ? order.preferredTable : free[Math.floor(roll.pick * free.length)];
      account = {
        id: randomUUID(),
        tableNumber: table,
        status: 'aberta',
        source: 'demo',
        openedAt: at,
        billRequestedAt: null,
        closedAt: null,
        autoBillAt: null,
        autoCloseAt: null,
        subtotalCents: 0,
        lastDeliverAt: null,
        activeUntil: null,
        manualActive: false,
        isNew: true,
        dirty: false,
        payment: null,
      };
      this.accounts.push(account);
    } else {
      return null;
    }

    account.subtotalCents += order.subtotalCents;
    account.lastDeliverAt = maxDate(account.lastDeliverAt, order.autoDeliverAt);
    account.activeUntil = maxDate(account.activeUntil, order.autoDeliverAt);
    const { billAfterMs, payAfterMs } = accountDelays(this.day, account.tableNumber, account.openedAt);
    account.autoBillAt = new Date(account.lastDeliverAt!.getTime() + billAfterMs);
    account.autoCloseAt = new Date(account.autoBillAt.getTime() + payAfterMs);
    account.dirty = true;
    return account.id;
  }
}

const maxDate = (a: Date | null, b: Date): Date => (a && a > b ? a : b);
