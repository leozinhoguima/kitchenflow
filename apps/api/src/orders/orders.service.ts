import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  ACTIVE_STATUSES,
  canCancel,
  CANCELLABLE_STATUSES,
  computeTiming,
  ORDER_STATUS_LABELS,
  elapsedSecondsFor,
  NEXT_STATUS,
  STATIONS,
  type OrderDto,
  type OrderHistoryResponse,
  type OrderStatus,
  type OrdersResponse,
  type Station,
} from '@kitchenflow/shared';
import { DataSource, In } from 'typeorm';
import { accountForSalonOrder } from '../accounts/open-account.js';
import { releaseAccountOfOrder } from '../accounts/release.js';
import { MenuItem } from '../database/entities/menu-item.entity.js';
import { OrderEvent } from '../database/entities/order-event.entity.js';
import { Order } from '../database/entities/order.entity.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { toOrderEventDto } from './order-events.js';
import type { CreateOrderDto } from './dto.js';

/** Quantos pedidos encerrados (entregues ou cancelados) devolver no máximo: só servem de histórico recente. */
const FINISHED_LIMIT = 30;
const FINISHED_STATUSES: OrderStatus[] = ['entregue', 'cancelado'];

/** Coluna com o horário em que o pedido chegou a cada etapa do fluxo. */
const STATUS_TIME_COLUMN = { preparando: 'started_at', pronto: 'ready_at', entregue: 'delivered_at' } as const;

export function toOrderDto(order: Order, now: Date): OrderDto {
  const elapsedSeconds = elapsedSecondsFor(order, now);
  const items = [...(order.items ?? [])]
    .sort((a, b) => STATIONS.indexOf(a.station) - STATIONS.indexOf(b.station))
    .map((i) => ({
      id: i.id,
      menuItemId: i.menuItemId,
      name: i.menuItem?.name ?? 'Item removido',
      quantity: i.quantity,
      notes: i.notes,
      station: i.station,
      targetMinutes: i.targetMinutes,
      unitPriceCents: i.unitPriceCents,
    }));
  return {
    id: order.id,
    number: order.number,
    tableNumber: order.tableNumber,
    status: order.status,
    notes: order.notes,
    source: order.source,
    targetMinutes: order.targetMinutes,
    createdAt: order.createdAt.toISOString(),
    startedAt: order.startedAt?.toISOString() ?? null,
    readyAt: order.readyAt?.toISOString() ?? null,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    cancelReason: order.cancelReason,
    accountId: order.accountId ?? null,
    elapsedSeconds,
    timing: computeTiming(elapsedSeconds, order.targetMinutes),
    stations: STATIONS.filter((s) => items.some((i) => i.station === s)),
    items,
  };
}

@Injectable()
export class OrdersService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    /** Avisos em tempo real (opcional: os testes podem criar o serviço sem ele). */
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  async list(statuses: OrderStatus[] = ACTIVE_STATUSES, station?: Station): Promise<OrdersResponse> {
    const now = new Date();
    const results: Order[] = [];
    const repo = this.dataSource.getRepository(Order);

    const base = () => {
      const qb = repo
        .createQueryBuilder('o')
        .leftJoinAndSelect('o.items', 'i')
        .leftJoinAndSelect('i.menuItem', 'm');
      if (station) {
        qb.andWhere(
          'EXISTS (SELECT 1 FROM order_items si WHERE si.order_id = o.id AND si.station = :station)',
          { station },
        );
      }
      return qb;
    };

    const active = statuses.filter((s) => !FINISHED_STATUSES.includes(s));
    if (active.length) {
      results.push(
        ...(await base().andWhere('o.status IN (:...active)', { active }).orderBy('o.created_at', 'ASC').getMany()),
      );
    }
    const finished = statuses.filter((s) => FINISHED_STATUSES.includes(s));
    if (finished.length) {
      // Busca os IDs mais recentes primeiro (o LIMIT não combina bem com JOIN de itens).
      const finishedAt = 'COALESCE(o.delivered_at, o.cancelled_at)';
      const recent = await repo
        .createQueryBuilder('o')
        .select('o.id', 'id')
        .where('o.status IN (:...finished)', { finished })
        .orderBy(finishedAt, 'DESC')
        .limit(FINISHED_LIMIT)
        .getRawMany<{ id: string }>();
      if (recent.length) {
        results.push(
          ...(await base()
            .andWhere('o.id IN (:...ids)', { ids: recent.map((r) => r.id) })
            .orderBy(finishedAt, 'DESC')
            .getMany()),
        );
      }
    }
    return { serverNow: now.toISOString(), orders: results.map((o) => toOrderDto(o, now)) };
  }

  async get(id: string): Promise<OrderDto> {
    const order = await this.findWithItems(id);
    return toOrderDto(order, new Date());
  }

  /**
   * Lança um pedido. Recusa itens fora do cardápio (400) e itens esgotados (409, com os nomes).
   * A conferência do cardápio acontece dentro da transação, com trava de leitura nas linhas dos itens:
   * se alguém marcar um item como esgotado ao mesmo tempo, uma das duas operações espera a outra.
   * O pedido entra na conta ativa da mesa (abre uma se a mesa estiver livre); mesa fechando a conta recusa (409).
   */
  async create(dto: CreateOrderDto): Promise<OrderDto> {
    const ids = [...new Set(dto.items.map((i) => i.menuItemId))];

    const id = await this.dataSource.transaction(async (m) => {
      const menu = await m.getRepository(MenuItem).find({
        where: { id: In(ids), active: true },
        lock: { mode: 'pessimistic_read' },
      });
      const byId = new Map(menu.map((item) => [item.id, item]));
      const missing = ids.filter((itemId) => !byId.has(itemId));
      if (missing.length) {
        throw new BadRequestException(`Itens fora do cardápio: ${missing.join(', ')}`);
      }
      const soldOut = menu.filter((item) => !item.available).map((item) => item.name);
      if (soldOut.length) {
        throw new ConflictException(
          `${soldOut.length > 1 ? 'Itens esgotados' : 'Item esgotado'}: ${soldOut.join(', ')}. Tire do pedido e envie de novo.`,
        );
      }

      const createdAt = new Date();
      const accountId = await accountForSalonOrder(m, dto.tableNumber, createdAt);
      const order = m.getRepository(Order).create({
        tableNumber: dto.tableNumber,
        accountId,
        notes: dto.notes?.trim() || null,
        status: 'novo',
        source: 'salao',
        targetMinutes: Math.max(...dto.items.map((i) => byId.get(i.menuItemId)!.targetMinutes)),
        createdAt,
        items: dto.items.map((i) => {
          const menuItem = byId.get(i.menuItemId)!;
          return {
            menuItemId: menuItem.id,
            quantity: i.quantity,
            notes: i.notes?.trim() || null,
            station: menuItem.station,
            targetMinutes: menuItem.targetMinutes,
            unitPriceCents: menuItem.priceCents,
          };
        }),
      });
      const saved = await m.getRepository(Order).save(order);
      await m.getRepository(OrderEvent).insert({
        orderId: saved.id,
        fromStatus: null,
        toStatus: 'novo',
        origin: 'app',
        createdAt: saved.createdAt,
      });
      return saved.id;
    });
    const created = await this.get(id);
    this.realtime?.orderCreated(created);
    this.realtime?.tablesChanged([created.tableNumber]);
    return created;
  }

  /** Muda o status seguindo o fluxo novo → preparando → pronto → entregue. */
  async updateStatus(id: string, status: OrderStatus): Promise<OrderDto> {
    const current = await this.dataSource.getRepository(Order).findOne({ where: { id }, select: { id: true, status: true } });
    if (!current) throw new NotFoundException('Pedido não encontrado');
    const expected = NEXT_STATUS[current.status];
    if (expected !== status) {
      throw new ConflictException(
        expected
          ? `O pedido está "${current.status}": o próximo passo é "${expected}", não "${status}".`
          : `O pedido já foi ${current.status === 'cancelado' ? 'cancelado' : 'entregue'}.`,
      );
    }
    // Aqui `status` é sempre o próximo passo do fluxo (preparando, pronto ou entregue).
    const column = STATUS_TIME_COLUMN[status as keyof typeof STATUS_TIME_COLUMN];
    // Status e histórico mudam juntos, na mesma transação.
    // Só atualiza se ninguém mudou o status no meio do caminho (dois tablets na mesma cozinha).
    // Entregar o último pedido de uma mesa já paga libera a mesa, na mesma transação.
    const released = await this.dataSource.transaction(async (m) => {
      const [rows] = await m.query(
        `UPDATE orders SET status = $1, ${column} = now() WHERE id = $2 AND status = $3 RETURNING ${column} AS at`,
        [status, id, current.status],
      );
      if (!rows?.length) {
        throw new ConflictException('O pedido foi atualizado por outra pessoa. Atualize a tela.');
      }
      await m.getRepository(OrderEvent).insert({
        orderId: id,
        fromStatus: current.status,
        toStatus: status,
        origin: 'app',
        createdAt: rows[0].at,
      });
      return status === 'entregue' ? releaseAccountOfOrder(m, id) : null;
    });
    const updated = await this.get(id);
    this.realtime?.orderUpdated(updated);
    if (released !== null) this.realtime?.tablesChanged([released]);
    return updated;
  }

  /**
   * Cancela um pedido que ainda não ficou pronto (novo ou preparando), com justificativa.
   * Status, horário, motivo e histórico mudam juntos, na mesma transação.
   */
  async cancel(id: string, reason: string): Promise<OrderDto> {
    const current = await this.dataSource.getRepository(Order).findOne({ where: { id }, select: { id: true, status: true } });
    if (!current) throw new NotFoundException('Pedido não encontrado');
    if (!canCancel(current.status)) {
      throw new ConflictException(
        current.status === 'cancelado'
          ? 'O pedido já foi cancelado.'
          : `Não dá para cancelar um pedido ${ORDER_STATUS_LABELS[current.status].toLowerCase()}: ` +
            `só pedidos ${CANCELLABLE_STATUSES.map((s) => ORDER_STATUS_LABELS[s].toLowerCase()).join(' ou ')}.`,
      );
    }
    const released = await this.dataSource.transaction(async (m) => {
      // Condicional ao status lido: se alguém avançou o pedido no meio do caminho, não cancela.
      const [rows] = await m.query(
        `UPDATE orders SET status = 'cancelado', cancelled_at = now(), cancel_reason = $1
          WHERE id = $2 AND status = $3 RETURNING cancelled_at AS at`,
        [reason, id, current.status],
      );
      if (!rows?.length) {
        throw new ConflictException('O pedido foi atualizado por outra pessoa. Atualize a tela.');
      }
      await m.getRepository(OrderEvent).insert({
        orderId: id,
        fromStatus: current.status,
        toStatus: 'cancelado',
        reason,
        origin: 'app',
        createdAt: rows[0].at,
      });
      // Cancelar o último pedido pendente de uma mesa já paga também libera a mesa.
      return releaseAccountOfOrder(m, id);
    });
    const cancelled = await this.get(id);
    this.realtime?.orderUpdated(cancelled);
    if (released !== null) this.realtime?.tablesChanged([released]);
    return cancelled;
  }

  /** Etapas do pedido em ordem cronológica. */
  async history(id: string): Promise<OrderHistoryResponse> {
    const order = await this.dataSource
      .getRepository(Order)
      .findOne({ where: { id }, select: { id: true, number: true, tableNumber: true, status: true } });
    if (!order) throw new NotFoundException('Pedido não encontrado');
    const events = await this.dataSource
      .getRepository(OrderEvent)
      .find({ where: { orderId: id }, order: { createdAt: 'ASC', id: 'ASC' } });
    return {
      orderId: order.id,
      number: order.number,
      tableNumber: order.tableNumber,
      status: order.status,
      events: events.map(toOrderEventDto),
    };
  }

  private async findWithItems(id: string): Promise<Order> {
    const order = await this.dataSource
      .getRepository(Order)
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.items', 'i')
      .leftJoinAndSelect('i.menuItem', 'm')
      .where('o.id = :id', { id })
      .getOne();
    if (!order) throw new NotFoundException('Pedido não encontrado');
    return order;
  }
}
