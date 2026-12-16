import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { OrderStatus } from '@kitchenflow/shared';
import { DataSource, EntityManager } from 'typeorm';
import { AccountPayment } from '../database/entities/account-payment.entity.js';
import { Account } from '../database/entities/account.entity.js';
import { MenuItem } from '../database/entities/menu-item.entity.js';
import { OrderEvent } from '../database/entities/order-event.entity.js';
import { OrderItem } from '../database/entities/order-item.entity.js';
import { Order } from '../database/entities/order.entity.js';
import { releaseDoneAccounts } from '../accounts/release.js';
import { withEventSql } from '../orders/order-events.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { DemoFloor, type FloorAccount } from './floor.js';
import { MENU_SEED } from './menu-seed.js';
import { accountDelays, dueArrivals, fitToMenu, HISTORY_MS, planOrder, TAKEOVER_MS, takeoverTimes } from './planner.js';
import { saoPauloDate } from './sao-paulo-date.js';

/** Intervalo mínimo entre duas rodadas na mesma instância (o app consulta a cada poucos segundos). */
const TICK_THROTTLE_MS = 1_500;

/**
 * Pedido do visitante parado: lançado pelo Salão, ainda não entregue, sem planejamento da demo e sem
 * nenhuma mudança desde $IDLE (agora − TAKEOVER_MS).
 */
const IDLE_ORDER_SQL = (idle: string) => `
  o.source = 'salao' AND o.status IN ('novo','preparando','pronto') AND o.auto_deliver_at IS NULL
  AND GREATEST(o.created_at, o.started_at, o.ready_at) <= ${idle}`;

/**
 * Conta do visitante parada: aberta ou fechando, sem pedido pendente e sem nenhuma atividade
 * (pedido novo, mudança de pedido ou pedido de conta) desde $IDLE.
 */
const IDLE_ACCOUNT_SQL = (idle: string) => `
  a.source = 'salao' AND a.status IN ('aberta','fechando')
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.account_id = a.id AND o.status IN ('novo','preparando','pronto'))
  AND GREATEST(
        a.opened_at, a.bill_requested_at,
        (SELECT max(GREATEST(o.created_at, o.started_at, o.ready_at, o.delivered_at, o.cancelled_at))
           FROM orders o WHERE o.account_id = a.id)
      ) <= ${idle}`;

export interface DemoStatus {
  serverNow: string;
  seedDate: string | null;
  nextOrderAt: string | null;
}

/**
 * Mantém a demonstração viva sem cron nem servidor ligado:
 * tudo acontece "sob demanda", quando a API é chamada.
 */
@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);
  private inflight: Promise<void> | null = null;
  private lastTickAt = 0;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    /** Avisa os aparelhos conectados quando a demo cria ou avança pedidos. */
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  /** Atualiza a demo até `now`. Chamadas seguidas na mesma instância são agrupadas. */
  tick(now: Date = new Date()): Promise<void> {
    if (this.inflight) return this.inflight;
    if (Date.now() - this.lastTickAt < TICK_THROTTLE_MS) return Promise.resolve();
    this.inflight = this.run(now).finally(() => {
      this.inflight = null;
      this.lastTickAt = Date.now();
    });
    return this.inflight;
  }

  async status(): Promise<DemoStatus> {
    const [row] = await this.dataSource.query(
      `SELECT seed_date::text AS seed_date, next_order_at FROM demo_state WHERE id = 1`,
    );
    return {
      serverNow: new Date().toISOString(),
      seedDate: row?.seed_date ?? null,
      nextOrderAt: row?.next_order_at ? new Date(row.next_order_at).toISOString() : null,
    };
  }

  private async run(now: Date): Promise<void> {
    let created = 0;
    let tablesChanged = 0;
    const today = saoPauloDate(now);

    const idleSince = new Date(now.getTime() - TAKEOVER_MS);

    // Caminho rápido (sem trava): na maioria das chamadas não há nada para gerar.
    const [state] = await this.dataSource.query(
      `SELECT seed_date::text AS seed_date, next_order_at,
              EXISTS (SELECT 1 FROM accounts
                       WHERE source = 'demo'
                         AND ((status = 'aberta' AND auto_bill_at <= $1) OR (status = 'fechando' AND auto_close_at <= $1))
                     ) AS accounts_due,
              EXISTS (SELECT 1 FROM orders o WHERE ${IDLE_ORDER_SQL('$2')}) AS orders_idle,
              EXISTS (SELECT 1 FROM accounts a WHERE ${IDLE_ACCOUNT_SQL('$2')}) AS accounts_idle
         FROM demo_state WHERE id = 1`,
      [now, idleSince],
    );
    const needsReset = state?.seed_date !== today;
    const needsOrders = !state?.next_order_at || new Date(state.next_order_at) <= now;

    if (needsReset || needsOrders || state?.accounts_due || state?.orders_idle || state?.accounts_idle) {
      await this.dataSource.transaction(async (m) => {
        // A trava garante que duas chamadas simultâneas não gerem pedidos repetidos.
        const [locked] = await m.query(
          `SELECT seed_date::text AS seed_date, next_order_at FROM demo_state WHERE id = 1 FOR UPDATE`,
        );
        let nextAt: Date;
        if (locked.seed_date !== today) {
          await this.reset(m);
          nextAt = new Date(now.getTime() - HISTORY_MS);
          this.logger.log(`Reset diário da demo (${today})`);
        } else {
          nextAt = locked.next_order_at ? new Date(locked.next_order_at) : now;
          // O visitante foi embora: a demo assume os pedidos e as contas dele que ficaram parados.
          tablesChanged += await this.takeOver(m, today, now, idleSince);
        }
        const floor = new DemoFloor(today, await this.loadFloor(m));
        if (nextAt <= now) {
          const { arrivals, nextAt: following } = dueArrivals(today, nextAt, now);
          created = await this.insertPlanned(m, today, arrivals, floor);
          await m.query(
            `UPDATE demo_state SET seed_date = $1, next_order_at = $2, last_generated_at = $3 WHERE id = 1`,
            [today, following, arrivals.at(-1) ?? null],
          );
        }
        // Contas da demo que já deviam ter pedido a conta ou pago (outra chamada pode ter feito enquanto esperávamos a trava).
        floor.advanceTo(now);
        tablesChanged += created + (await this.saveFloor(m, floor));
      });
    }

    const { advanced, released } = await this.autoAdvance(now);
    // Depois do COMMIT: quem receber o aviso e consultar a API já encontra os pedidos.
    this.realtime?.ordersChanged({ created, advanced });
    if (tablesChanged || released.length) this.realtime?.tablesChanged(released);
  }

  /**
   * A demo não mexe no que o visitante lançou, mas assume o que ficou parado por TAKEOVER_MS:
   * - pedido: ganha horários de preparo, pronto e entrega a partir de agora (a cozinha virtual avança);
   * - conta sem pedido pendente: passa a ser da demo, que pede a conta agora e paga alguns minutos depois.
   * Devolve quantas contas mudaram.
   */
  private async takeOver(m: EntityManager, day: string, now: Date, idleSince: Date): Promise<number> {
    const orders: { id: string }[] = await m.query(
      `SELECT o.id FROM orders o WHERE ${IDLE_ORDER_SQL('$1')} FOR UPDATE SKIP LOCKED`,
      [idleSince],
    );
    for (const { id } of orders) {
      const t = takeoverTimes(id, now);
      await m.query(
        `UPDATE orders SET auto_start_at = $2, auto_ready_at = $3, auto_deliver_at = $4 WHERE id = $1 AND auto_deliver_at IS NULL`,
        [id, t.startAt, t.readyAt, t.deliverAt],
      );
    }

    const accounts: { id: string; table_number: number; opened_at: Date }[] = await m.query(
      `SELECT a.id, a.table_number, a.opened_at FROM accounts a WHERE ${IDLE_ACCOUNT_SQL('$1')} FOR UPDATE SKIP LOCKED`,
      [idleSince],
    );
    for (const a of accounts) {
      const { payAfterMs } = accountDelays(day, a.table_number, new Date(a.opened_at));
      await m.query(
        `UPDATE accounts SET source = 'demo', auto_bill_at = $2, auto_close_at = $3 WHERE id = $1`,
        [a.id, now, new Date(now.getTime() + payAfterMs)],
      );
    }
    if (orders.length || accounts.length) {
      this.logger.log(`Demo assumiu ${orders.length} pedido(s) e ${accounts.length} conta(s) parados do visitante`);
    }
    return accounts.length;
  }

  /** Contas ativas (abertas, fechando ou pagas aguardando a entrega), com o que a simulação do salão precisa saber. */
  private async loadFloor(m: EntityManager): Promise<FloorAccount[]> {
    const rows: {
      id: string;
      table_number: number;
      status: FloorAccount['status'];
      source: FloorAccount['source'];
      opened_at: Date;
      bill_requested_at: Date | null;
      auto_bill_at: Date | null;
      auto_close_at: Date | null;
      subtotal: number;
      last_deliver: Date | null;
      active_until: Date | null;
      manual_active: boolean | null;
    }[] = await m.query(`
      SELECT a.id, a.table_number, a.status, a.source, a.opened_at, a.bill_requested_at, a.auto_bill_at, a.auto_close_at,
             COALESCE(sum(i.quantity * i.unit_price_cents) FILTER (WHERE o.status <> 'cancelado'), 0)::int AS subtotal,
             max(o.auto_deliver_at) AS last_deliver,
             max(o.auto_deliver_at) FILTER (WHERE o.status IN ('novo','preparando','pronto')) AS active_until,
             bool_or(o.source <> 'demo' AND o.status IN ('novo','preparando','pronto')) AS manual_active
        FROM accounts a
        LEFT JOIN orders o ON o.account_id = a.id
        LEFT JOIN order_items i ON i.order_id = o.id
       WHERE a.status IN ('aberta','fechando','aguardando')
       GROUP BY a.id`);
    return rows.map((r) => ({
      id: r.id,
      tableNumber: r.table_number,
      status: r.status,
      source: r.source,
      openedAt: new Date(r.opened_at),
      billRequestedAt: r.bill_requested_at ? new Date(r.bill_requested_at) : null,
      closedAt: null,
      autoBillAt: r.auto_bill_at ? new Date(r.auto_bill_at) : null,
      autoCloseAt: r.auto_close_at ? new Date(r.auto_close_at) : null,
      subtotalCents: r.subtotal,
      lastDeliverAt: r.last_deliver ? new Date(r.last_deliver) : null,
      activeUntil: r.active_until ? new Date(r.active_until) : null,
      manualActive: Boolean(r.manual_active),
      isNew: false,
      dirty: false,
      payment: null,
    }));
  }

  /**
   * Grava as contas que a simulação criou ou mudou. Primeiro as que já existiam (uma mesa liberada
   * pode receber uma conta nova na mesma rodada) e depois as novas. Devolve quantas mudaram.
   */
  private async saveFloor(m: EntityManager, floor: DemoFloor): Promise<number> {
    const changes = floor.changes;
    const ordered = [...changes.filter((a) => !a.isNew), ...changes.filter((a) => a.isNew)];
    for (const a of ordered) {
      const values = {
        id: a.id,
        tableNumber: a.tableNumber,
        status: a.status,
        source: a.source,
        openedAt: a.openedAt,
        billRequestedAt: a.billRequestedAt,
        closedAt: a.closedAt,
        // A demo só paga quando todos os pedidos da conta já foram entregues: a mesa fica livre na hora.
        ...(a.status === 'paga' ? { releasedAt: a.closedAt } : {}),
        autoBillAt: a.status === 'paga' ? null : a.autoBillAt,
        autoCloseAt: a.status === 'paga' ? null : a.autoCloseAt,
        ...(a.payment
          ? {
              serviceFee: a.payment.serviceFee,
              subtotalCents: a.payment.subtotalCents,
              discountCents: a.payment.discountCents,
              discountReason: a.payment.discount?.reason ?? null,
              serviceCents: a.payment.serviceCents,
              totalCents: a.payment.totalCents,
            }
          : {}),
      };
      if (a.isNew) await m.getRepository(Account).insert(values);
      else await m.getRepository(Account).update({ id: a.id }, values);
      if (a.payment?.payments.length) {
        await m.getRepository(AccountPayment).insert(
          a.payment.payments.map((p) => ({ ...p, accountId: a.id, createdAt: a.closedAt! })),
        );
      }
    }
    return changes.length;
  }

  /** Apaga os pedidos e recria o cardápio original. */
  private async reset(m: EntityManager): Promise<void> {
    await m.query(`TRUNCATE order_events, order_items, orders, account_payments, accounts, menu_items RESTART IDENTITY`);
    await m.getRepository(MenuItem).insert(
      MENU_SEED.map((s) => ({
        key: s.key,
        name: s.name,
        description: s.description,
        station: s.station,
        targetMinutes: s.targetMinutes,
        priceCents: s.priceCents,
        active: true,
        available: true,
      })),
    );
  }

  /**
   * Cria os pedidos que chegaram, em ordem de horário, cada um na conta escolhida pelo salão da demo.
   * Devolve quantos foram criados.
   */
  private async insertPlanned(m: EntityManager, day: string, arrivals: Date[], floor: DemoFloor): Promise<number> {
    if (arrivals.length === 0) return 0;
    const menu = await m.getRepository(MenuItem).find({ where: { active: true } });
    const byKey = new Map(menu.filter((item) => item.key).map((item) => [item.key!, item]));

    // Itens esgotados ficam de fora; pedido que ficaria vazio não é criado.
    // A mesa de cada pedido depende das contas abertas naquele instante: decide em ordem de horário.
    // Sem mesa livre (nem conta da demo aberta), o pedido não é criado.
    const planned = arrivals.flatMap((at) => {
      const plan = planOrder(day, at);
      const fitted = fitToMenu(plan, byKey);
      if (!fitted) return [];
      const accountId = floor.place({
        createdAt: plan.createdAt,
        autoDeliverAt: plan.autoDeliverAt,
        preferredTable: plan.tableNumber,
        subtotalCents: fitted.items.reduce((sum, it) => sum + it.quantity * it.menuItem.priceCents, 0),
      });
      if (!accountId) return [];
      const tableNumber = floor.changes.find((a) => a.id === accountId)!.tableNumber;
      return [{ ...plan, ...fitted, accountId, tableNumber }];
    });
    // As contas precisam existir antes dos pedidos que apontam para elas.
    await this.saveFloor(m, floor);
    floor.markSaved();
    const orderRepo = m.getRepository(Order);
    const itemRepo = m.getRepository(OrderItem);

    // Em lotes, para não montar um INSERT gigante depois de um período longo sem acessos.
    for (let i = 0; i < planned.length; i += 50) {
      const batch = planned.slice(i, i + 50);
      const result = await orderRepo.insert(
        batch.map((p) => ({
          tableNumber: p.tableNumber,
          accountId: p.accountId,
          notes: p.notes,
          status: 'novo' as const,
          source: 'demo' as const,
          targetMinutes: p.targetMinutes,
          createdAt: p.createdAt,
          autoStartAt: p.autoStartAt,
          autoReadyAt: p.autoReadyAt,
          autoDeliverAt: p.autoDeliverAt,
        })),
      );
      const orderIds = result.identifiers.map((r) => r.id as string);
      await itemRepo.insert(
        batch.flatMap((p, idx) =>
          p.items.map((it) => ({
            orderId: orderIds[idx],
            menuItemId: it.menuItem.id,
            quantity: it.quantity,
            notes: it.notes,
            station: it.menuItem.station,
            targetMinutes: it.menuItem.targetMinutes,
            unitPriceCents: it.menuItem.priceCents,
          })),
        ),
      );
      await m.getRepository(OrderEvent).insert(
        batch.map((p, idx) => ({
          orderId: orderIds[idx],
          fromStatus: null,
          toStatus: 'novo' as const,
          origin: 'demo' as const,
          createdAt: p.createdAt,
        })),
      );
    }
    return planned.length;
  }

  /**
   * "Cozinha virtual": avança os pedidos planejados pela demo (os dela e os do visitante que ela assumiu)
   * conforme os horários. Se alguém já mexeu no pedido, respeita: só avança a partir do status atual,
   * com um tempo mínimo depois da última mudança.
   * Na mesma transação, libera as mesas pagas cujo último pedido acabou de ser entregue.
   * Devolve quantas mudanças de status foram feitas e as mesas liberadas.
   */
  private async autoAdvance(now: Date): Promise<{ advanced: number; released: number[] }> {
    return this.dataSource.transaction(async (m) => {
      // Cada passo muda o pedido e grava o histórico no mesmo comando (veja withEventSql).
      const step = async (update: string, from: OrderStatus, to: OrderStatus): Promise<number> =>
        ((await m.query(withEventSql(update, from, to, 'demo'), [now])) as unknown[]).length;
      const advanced = await this.advanceSteps(step);
      const released = advanced ? await releaseDoneAccounts(m) : [];
      return { advanced, released };
    });
  }

  private async advanceSteps(step: (update: string, from: OrderStatus, to: OrderStatus) => Promise<number>): Promise<number> {
    const started = await step(
      `UPDATE orders SET status = 'preparando', started_at = auto_start_at
        WHERE (source = 'demo' OR auto_deliver_at IS NOT NULL) AND status = 'novo' AND auto_start_at <= $1
        RETURNING id, started_at AS at`,
      'novo',
      'preparando',
    );
    const ready = await step(
      `UPDATE orders SET status = 'pronto',
              ready_at = GREATEST(auto_ready_at, started_at + interval '45 seconds')
        WHERE (source = 'demo' OR auto_deliver_at IS NOT NULL) AND status = 'preparando'
          AND GREATEST(auto_ready_at, started_at + interval '45 seconds') <= $1
        RETURNING id, ready_at AS at`,
      'preparando',
      'pronto',
    );
    const delivered = await step(
      `UPDATE orders SET status = 'entregue',
              delivered_at = GREATEST(auto_deliver_at, ready_at + interval '60 seconds')
        WHERE (source = 'demo' OR auto_deliver_at IS NOT NULL) AND status = 'pronto'
          AND GREATEST(auto_deliver_at, ready_at + interval '60 seconds') <= $1
        RETURNING id, delivered_at AS at`,
      'pronto',
      'entregue',
    );
    return started + ready + delivered;
  }
}
