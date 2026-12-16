import { Injectable, Logger } from '@nestjs/common';
import {
  REALTIME_EVENTS,
  type MenuItemDto,
  type OrderDto,
  type OrdersChangedEvent,
  type RealtimeEventName,
  type RealtimeEventPayloads,
} from '@kitchenflow/shared';
import type { Server } from 'socket.io';

/**
 * Avisa os aparelhos conectados quando algo muda.
 * Sem servidor Socket.IO (ex.: na Vercel, que não mantém conexões abertas) os avisos são ignorados
 * e o app continua atualizando por consulta periódica.
 */
@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private server: Server | null = null;

  attach(server: Server): void {
    this.server = server;
  }

  get connectedClients(): number {
    // Conexões ainda abertas (quem acabou de sair já não conta).
    return this.server?.sockets.sockets.size ?? 0;
  }

  orderCreated(order: OrderDto): void {
    this.emit(REALTIME_EVENTS.orderCreated, {
      orderId: order.id,
      number: order.number,
      tableNumber: order.tableNumber,
      source: order.source,
    });
  }

  orderUpdated(order: OrderDto): void {
    this.emit(REALTIME_EVENTS.orderUpdated, {
      orderId: order.id,
      number: order.number,
      tableNumber: order.tableNumber,
      status: order.status,
    });
  }

  ordersChanged(change: OrdersChangedEvent): void {
    if (change.created === 0 && change.advanced === 0) return;
    this.emit(REALTIME_EVENTS.ordersChanged, change);
  }

  /** Contas mudaram: `tables` vazio = várias mesas (demonstração). */
  tablesChanged(tables: number[]): void {
    this.emit(REALTIME_EVENTS.tablesChanged, { tables });
  }

  menuUpdated(item: MenuItemDto): void {
    this.emit(REALTIME_EVENTS.menuUpdated, { itemId: item.id, available: item.available });
  }

  private emit<E extends RealtimeEventName>(event: E, payload: RealtimeEventPayloads[E]): void {
    if (!this.server) return;
    try {
      this.server.emit(event, payload);
    } catch (err) {
      // Um aviso que falhou não pode desfazer a operação que já foi gravada no banco.
      this.logger.warn(`Falha ao enviar ${event}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
