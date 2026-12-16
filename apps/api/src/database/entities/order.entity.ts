import { Column, Entity, Generated, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import type { OrderSource, OrderStatus } from '@kitchenflow/shared';
import { Account } from './account.entity.js';
import { OrderItem } from './order-item.entity.js';

@Entity({ name: 'orders' })
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Número curto exibido na cozinha (#101, #102...). Recomeça a cada reset diário. */
  @Column({ type: 'int', unique: true })
  @Generated('increment')
  number: number;

  @Column({ name: 'table_number', type: 'int' })
  tableNumber: number;

  @Index()
  @Column({ type: 'varchar', length: 20, default: 'novo' })
  status: OrderStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 10, default: 'salao' })
  source: OrderSource;

  /** Tempo-alvo do pedido (o maior tempo-alvo entre os itens), em minutos. */
  @Column({ name: 'target_minutes', type: 'int' })
  targetMinutes: number;

  @Index()
  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ name: 'ready_at', type: 'timestamptz', nullable: true })
  readyAt: Date | null;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  /** Justificativa do cancelamento. */
  @Column({ name: 'cancel_reason', type: 'varchar', length: 200, nullable: true })
  cancelReason: string | null;

  /** Planejamento da "cozinha virtual" (só pedidos da demo): avança o pedido se ninguém avançar antes. */
  @Column({ name: 'auto_start_at', type: 'timestamptz', nullable: true })
  autoStartAt: Date | null;

  @Column({ name: 'auto_ready_at', type: 'timestamptz', nullable: true })
  autoReadyAt: Date | null;

  @Column({ name: 'auto_deliver_at', type: 'timestamptz', nullable: true })
  autoDeliverAt: Date | null;

  /** Conta da mesa em que o pedido entrou (null em pedidos de antes das contas). */
  @Index('IDX_orders_account')
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId: string | null;

  @ManyToOne(() => Account, (a) => a.orders, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'account_id' })
  account: Relation<Account> | null;

  @OneToMany(() => OrderItem, (item) => item.order, { cascade: true })
  items: Relation<OrderItem>[];
}
