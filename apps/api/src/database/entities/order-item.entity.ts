import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import type { Station } from '@kitchenflow/shared';
import { MenuItem } from './menu-item.entity.js';
import { Order } from './order.entity.js';

@Entity({ name: 'order_items' })
export class OrderItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Relation<Order>;

  @Column({ name: 'menu_item_id', type: 'uuid' })
  menuItemId: string;

  @ManyToOne(() => MenuItem, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'menu_item_id' })
  menuItem: Relation<MenuItem>;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  notes: string | null;

  /** Cópia da estação e do tempo-alvo no momento do pedido (o cardápio pode mudar depois). */
  @Index()
  @Column({ type: 'varchar', length: 20 })
  station: Station;

  @Column({ name: 'target_minutes', type: 'int' })
  targetMinutes: number;

  /** Preço unitário no momento do pedido, em centavos. */
  @Column({ name: 'unit_price_cents', type: 'int' })
  unitPriceCents: number;
}
