import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  ACTIVE_STATUSES,
  computeTiming,
  elapsedSecondsFor,
  NEXT_STATUS,
  STATIONS,
  type OrderDto,
  type OrderStatus,
  type OrdersResponse,
  type Station,
} from '@kitchenflow/shared';
import { DataSource, In } from 'typeorm';
import { MenuItem } from '../database/entities/menu-item.entity.js';
import { Order } from '../database/entities/order.entity.js';
import type { CreateOrderDto } from './dto.js';

/** Quantos pedidos entregues devolver no máximo (eles só servem de histórico recente). */
const DELIVERED_LIMIT = 30;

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
    elapsedSeconds,
    timing: computeTiming(elapsedSeconds, order.targetMinutes),
    stations: STATIONS.filter((s) => items.some((i) => i.station === s)),
    items,
  };
}

@Injectable()
export class OrdersService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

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

    const active = statuses.filter((s) => s !== 'entregue');
    if (active.length) {
      results.push(
        ...(await base().andWhere('o.status IN (:...active)', { active }).orderBy('o.created_at', 'ASC').getMany()),
      );
    }
    if (statuses.includes('entregue')) {
      // Busca os IDs mais recentes primeiro (o LIMIT não combina bem com JOIN de itens).
      const recent = await repo.find({
        select: { id: true },
        where: { status: 'entregue' },
        order: { deliveredAt: 'DESC' },
        take: DELIVERED_LIMIT,
      });
      if (recent.length) {
        results.push(
          ...(await base()
            .andWhere('o.id IN (:...ids)', { ids: recent.map((r) => r.id) })
            .orderBy('o.delivered_at', 'DESC')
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

  async create(dto: CreateOrderDto): Promise<OrderDto> {
    const ids = [...new Set(dto.items.map((i) => i.menuItemId))];
    const menu = await this.dataSource.getRepository(MenuItem).findBy({ id: In(ids), active: true });
    const byId = new Map(menu.map((m) => [m.id, m]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length) {
      throw new BadRequestException(`Itens fora do cardápio: ${missing.join(', ')}`);
    }

    const id = await this.dataSource.transaction(async (m) => {
      const order = m.getRepository(Order).create({
        tableNumber: dto.tableNumber,
        notes: dto.notes?.trim() || null,
        status: 'novo',
        source: 'salao',
        targetMinutes: Math.max(...dto.items.map((i) => byId.get(i.menuItemId)!.targetMinutes)),
        createdAt: new Date(),
        items: dto.items.map((i) => {
          const menuItem = byId.get(i.menuItemId)!;
          return {
            menuItemId: menuItem.id,
            quantity: i.quantity,
            notes: i.notes?.trim() || null,
            station: menuItem.station,
            targetMinutes: menuItem.targetMinutes,
          };
        }),
      });
      const saved = await m.getRepository(Order).save(order);
      return saved.id;
    });
    return this.get(id);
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
          : `O pedido já foi entregue.`,
      );
    }
    const column = { preparando: 'started_at', pronto: 'ready_at', entregue: 'delivered_at', novo: null }[status];
    // Só atualiza se ninguém mudou o status no meio do caminho (dois tablets na mesma cozinha).
    const result = await this.dataSource.query(
      `UPDATE orders SET status = $1, ${column} = now() WHERE id = $2 AND status = $3`,
      [status, id, current.status],
    );
    const affected = Array.isArray(result) ? result[1] : 0;
    if (affected === 0) {
      throw new ConflictException('O pedido foi atualizado por outra pessoa. Atualize a tela.');
    }
    return this.get(id);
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
