import type { OrderEventDto, OrderEventOrigin, OrderStatus } from '@kitchenflow/shared';
import type { OrderEvent } from '../database/entities/order-event.entity.js';

export function toOrderEventDto(e: OrderEvent): OrderEventDto {
  return {
    id: String(e.id),
    fromStatus: e.fromStatus,
    toStatus: e.toStatus,
    reason: e.reason,
    origin: e.origin,
    createdAt: new Date(e.createdAt).toISOString(),
  };
}

/**
 * Envolve um `UPDATE orders ... RETURNING id, <horário> AS at` para gravar o histórico
 * no MESMO comando SQL: ou o pedido muda e o evento é gravado, ou nada acontece.
 * Usado nas mudanças em lote (cozinha virtual da demo), que não abrem transação.
 * Devolve uma linha por pedido que mudou.
 */
export function withEventSql(updateReturningIdAndAt: string, from: OrderStatus, to: OrderStatus, origin: OrderEventOrigin): string {
  return `WITH changed AS (${updateReturningIdAndAt})
    INSERT INTO order_events (order_id, from_status, to_status, origin, created_at)
    SELECT id, '${from}', '${to}', '${origin}', at FROM changed ORDER BY at, id
    RETURNING order_id`;
}
