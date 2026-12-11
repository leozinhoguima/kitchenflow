import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { MenuItem } from '../database/entities/menu-item.entity.js';
import { OrderItem } from '../database/entities/order-item.entity.js';
import { Order } from '../database/entities/order.entity.js';
import { MENU_SEED } from './menu-seed.js';
import { dueArrivals, HISTORY_MS, planOrder } from './planner.js';
import { saoPauloDate } from './sao-paulo-date.js';

/** Intervalo mínimo entre duas rodadas na mesma instância (o app consulta a cada poucos segundos). */
const TICK_THROTTLE_MS = 1_500;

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

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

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
    const today = saoPauloDate(now);

    // Caminho rápido (sem trava): na maioria das chamadas não há nada para gerar.
    const [state] = await this.dataSource.query(
      `SELECT seed_date::text AS seed_date, next_order_at FROM demo_state WHERE id = 1`,
    );
    const needsReset = state?.seed_date !== today;
    const needsOrders = !state?.next_order_at || new Date(state.next_order_at) <= now;

    if (needsReset || needsOrders) {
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
        }
        if (nextAt > now) return; // outra chamada já gerou tudo enquanto esperávamos a trava

        const { arrivals, nextAt: following } = dueArrivals(today, nextAt, now);
        await this.insertPlanned(m, today, arrivals);
        await m.query(
          `UPDATE demo_state SET seed_date = $1, next_order_at = $2, last_generated_at = $3 WHERE id = 1`,
          [today, following, arrivals.at(-1) ?? null],
        );
      });
    }

    await this.autoAdvance(now);
  }

  /** Apaga os pedidos e recria o cardápio original. */
  private async reset(m: EntityManager): Promise<void> {
    await m.query(`TRUNCATE order_items, orders, menu_items RESTART IDENTITY`);
    await m.getRepository(MenuItem).insert(
      MENU_SEED.map((s) => ({
        key: s.key,
        name: s.name,
        description: s.description,
        station: s.station,
        targetMinutes: s.targetMinutes,
        priceCents: s.priceCents,
        active: true,
      })),
    );
  }

  private async insertPlanned(m: EntityManager, day: string, arrivals: Date[]): Promise<void> {
    if (arrivals.length === 0) return;
    const menu = await m.getRepository(MenuItem).find();
    const byKey = new Map(menu.map((item) => [item.key, item]));

    const planned = arrivals.map((at) => planOrder(day, at));
    const orderRepo = m.getRepository(Order);
    const itemRepo = m.getRepository(OrderItem);

    // Em lotes, para não montar um INSERT gigante depois de um período longo sem acessos.
    for (let i = 0; i < planned.length; i += 50) {
      const batch = planned.slice(i, i + 50);
      const result = await orderRepo.insert(
        batch.map((p) => ({
          tableNumber: p.tableNumber,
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
      const items = batch.flatMap((p, idx) => {
        const orderId = result.identifiers[idx].id as string;
        return p.items.flatMap((it) => {
          const menuItem = byKey.get(it.menuKey);
          if (!menuItem) return []; // item removido do cardápio: ignora
          return [
            {
              orderId,
              menuItemId: menuItem.id,
              quantity: it.quantity,
              notes: it.notes,
              station: menuItem.station,
              targetMinutes: menuItem.targetMinutes,
            },
          ];
        });
      });
      if (items.length) await itemRepo.insert(items);
    }
  }

  /**
   * "Cozinha virtual": avança os pedidos da demo conforme o planejado.
   * Se alguém já mexeu no pedido, respeita: só avança a partir do status atual,
   * com um tempo mínimo depois da última mudança.
   */
  private async autoAdvance(now: Date): Promise<void> {
    await this.dataSource.query(
      `UPDATE orders SET status = 'preparando', started_at = auto_start_at
        WHERE source = 'demo' AND status = 'novo' AND auto_start_at <= $1`,
      [now],
    );
    await this.dataSource.query(
      `UPDATE orders SET status = 'pronto',
              ready_at = GREATEST(auto_ready_at, started_at + interval '45 seconds')
        WHERE source = 'demo' AND status = 'preparando'
          AND GREATEST(auto_ready_at, started_at + interval '45 seconds') <= $1`,
      [now],
    );
    await this.dataSource.query(
      `UPDATE orders SET status = 'entregue',
              delivered_at = GREATEST(auto_deliver_at, ready_at + interval '60 seconds')
        WHERE source = 'demo' AND status = 'pronto'
          AND GREATEST(auto_deliver_at, ready_at + interval '60 seconds') <= $1`,
      [now],
    );
  }
}
