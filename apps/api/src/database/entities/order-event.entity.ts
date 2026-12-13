import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import type { OrderEventOrigin, OrderStatus } from '@kitchenflow/shared';
import { Order } from './order.entity.js';

/**
 * Histórico do pedido: uma linha por mudança de status (inclusive a criação).
 * É gravado na mesma transação/comando que muda o status, então nunca fica diferente do pedido.
 */
@Entity({ name: 'order_events' })
@Index('IDX_order_events_order_created', ['orderId', 'createdAt'])
export class OrderEvent {
  /** Sequencial: desempata eventos com o mesmo horário. */
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Relation<Order>;

  @Column({ name: 'from_status', type: 'varchar', length: 20, nullable: true })
  fromStatus: OrderStatus | null;

  @Column({ name: 'to_status', type: 'varchar', length: 20 })
  toStatus: OrderStatus;

  @Column({ type: 'varchar', length: 200, nullable: true })
  reason: string | null;

  @Column({ type: 'varchar', length: 10 })
  origin: OrderEventOrigin;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
