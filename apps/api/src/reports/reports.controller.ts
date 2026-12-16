import { Controller, Get, Injectable, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { PAYMENT_METHODS, STATIONS, TIMEZONE, type PaymentMethod, type ReportsResponse, type Station } from '@kitchenflow/shared';
import { DataSource } from 'typeorm';
import { DemoTickInterceptor } from '../demo/demo-tick.interceptor.js';

const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
const rate = (part: number, total: number) => (total ? Math.round((part / total) * 1000) / 10 : 0);

/**
 * Regras dos relatórios:
 * - Pedidos cancelados não entram em nenhuma conta (total, prazos, pratos, pedidos por hora):
 *   aparecem só no número de cancelados. Como só se cancela antes de ficar pronto, eles nunca têm ready_at.
 * - "Pronto" = pedido que chegou a ficar pronto (status pronto ou entregue).
 * - Atrasado = ficou pronto depois do tempo-alvo (entrada → pronto).
 * - Atrasos por estação: o atraso conta para a estação do item mais demorado do pedido
 *   (é ele que define o tempo-alvo). Um refrigerante não "atrasa" junto com a picanha.
 */
@Injectable()
export class ReportsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async summary(): Promise<ReportsResponse> {
    const finishedLate = `(ready_at - created_at) > make_interval(mins => target_minutes)`;

    const [[totals], byStation, topItems, perHour, [demo], [billing], byMethod] = await Promise.all([
      this.db.query(`
        SELECT count(*) FILTER (WHERE status <> 'cancelado')::int AS orders,
               count(*) FILTER (WHERE status = 'cancelado')::int AS cancelled,
               count(*) FILTER (WHERE ready_at IS NOT NULL)::int AS finished,
               count(*) FILTER (WHERE ready_at IS NOT NULL AND ${finishedLate})::int AS late,
               count(*) FILTER (WHERE status IN ('novo','preparando','pronto'))::int AS active,
               avg(EXTRACT(EPOCH FROM ready_at - created_at) / 60) FILTER (WHERE ready_at IS NOT NULL) AS avg_total,
               avg(EXTRACT(EPOCH FROM ready_at - started_at) / 60) FILTER (WHERE ready_at IS NOT NULL AND started_at IS NOT NULL) AS avg_cook
          FROM orders`),
      this.db.query(`
        SELECT s.station,
               count(*)::int AS finished,
               count(*) FILTER (WHERE ${finishedLate.replace(/ready_at|created_at|target_minutes/g, (c) => `o.${c}`)})::int AS late
          FROM orders o
          JOIN LATERAL (SELECT DISTINCT station FROM order_items
                        WHERE order_id = o.id AND target_minutes = o.target_minutes) s ON true
         WHERE o.ready_at IS NOT NULL
         GROUP BY s.station`),
      this.db.query(`
        SELECT i.menu_item_id, m.name, m.station, sum(i.quantity)::int AS quantity
          FROM order_items i
          JOIN orders o ON o.id = i.order_id AND o.status <> 'cancelado'
          JOIN menu_items m ON m.id = i.menu_item_id
         GROUP BY i.menu_item_id, m.name, m.station
         ORDER BY quantity DESC, m.name
         LIMIT 10`),
      this.db.query(
        `SELECT to_char(date_trunc('hour', created_at AT TIME ZONE $1), 'YYYY-MM-DD"T"HH24:00') AS hour,
                count(*)::int AS orders
           FROM orders
          WHERE status <> 'cancelado'
          GROUP BY 1
          ORDER BY 1`,
        [TIMEZONE],
      ),
      this.db.query(`SELECT min(created_at) AS since FROM orders`),
      // Caixa: contas pagas, inclusive as que ainda aguardam a entrega de algum pedido.
      this.db.query(`
        SELECT count(*)::int AS accounts,
               COALESCE(sum(total_cents), 0)::int AS revenue,
               COALESCE(sum(service_cents), 0)::int AS service,
               COALESCE(sum(discount_cents), 0)::int AS discount,
               count(*) FILTER (WHERE discount_cents > 0)::int AS discounted
          FROM accounts WHERE status IN ('aguardando','paga')`),
      this.db.query(`
        SELECT p.method, sum(p.amount_cents)::int AS amount, count(*)::int AS payments
          FROM account_payments p
          JOIN accounts a ON a.id = p.account_id AND a.status IN ('aguardando','paga')
         GROUP BY p.method`),
    ]);
    const methodRows = new Map<string, { amount: number; payments: number }>(
      byMethod.map((r: { method: string; amount: number; payments: number }) => [r.method, r]),
    );

    const stationRows = new Map<string, { finished: number; late: number }>(
      byStation.map((r: { station: string; finished: number; late: number }) => [r.station, r]),
    );

    return {
      serverNow: new Date().toISOString(),
      since: demo?.since ? new Date(demo.since).toISOString() : new Date().toISOString(),
      totals: {
        orders: totals.orders,
        finished: totals.finished,
        late: totals.late,
        active: totals.active,
        cancelled: totals.cancelled,
        onTimeRate: rate(totals.finished - totals.late, totals.finished),
      },
      avgTotalMinutes: round1(totals.avg_total === null ? null : Number(totals.avg_total)),
      avgCookMinutes: round1(totals.avg_cook === null ? null : Number(totals.avg_cook)),
      delaysByStation: STATIONS.map((station: Station) => {
        const row = stationRows.get(station) ?? { finished: 0, late: 0 };
        return { station, finished: row.finished, late: row.late, lateRate: rate(row.late, row.finished) };
      }),
      topItems: topItems.map((r: { menu_item_id: string; name: string; station: Station; quantity: number }) => ({
        menuItemId: r.menu_item_id,
        name: r.name,
        station: r.station,
        quantity: r.quantity,
      })),
      ordersPerHour: perHour.map((r: { hour: string; orders: number }) => ({ hour: r.hour, orders: r.orders })),
      billing: {
        revenueCents: billing.revenue,
        accounts: billing.accounts,
        avgTicketCents: billing.accounts ? Math.round(billing.revenue / billing.accounts) : null,
        serviceCents: billing.service,
        discountCents: billing.discount,
        discountedAccounts: billing.discounted,
        byMethod: PAYMENT_METHODS.map((method: PaymentMethod) => ({
          method,
          amountCents: methodRows.get(method)?.amount ?? 0,
          payments: methodRows.get(method)?.payments ?? 0,
        })),
      },
    };
  }
}

@ApiTags('Relatórios')
@Controller('reports')
@UseInterceptors(DemoTickInterceptor)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @ApiOperation({
    summary: 'Relatórios do dia da demo',
    description:
      'Tempo médio de preparo, atrasos por estação, pratos mais pedidos e pedidos por hora (horário de São Paulo). ' +
      'Pedidos cancelados ficam fora das contas e aparecem só em totals.cancelled. ' +
      'Atrasado = ficou pronto depois do tempo-alvo do pedido. Nos atrasos por estação, o pedido conta para a estação do item mais demorado.',
  })
  @ApiOkResponse({ description: 'Resumo dos relatórios' })
  summary(): Promise<ReportsResponse> {
    return this.reports.summary();
  }
}
