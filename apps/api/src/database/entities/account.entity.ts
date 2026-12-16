import { Column, Entity, OneToMany, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import type { AccountStatus, OrderSource } from '@kitchenflow/shared';
import { AccountPayment } from './account-payment.entity.js';
import { Order } from './order.entity.js';

/**
 * Conta da mesa (sessão): abre no primeiro pedido de uma mesa livre, junta os pedidos seguintes
 * e é paga. Só pode haver uma conta ativa (aberta, fechando ou aguardando a entrega) por mesa
 * (índice único parcial no banco).
 */
@Entity({ name: 'accounts' })
export class Account {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'table_number', type: 'int' })
  tableNumber: number;

  @Column({ type: 'varchar', length: 10, default: 'aberta' })
  status: AccountStatus;

  /** `demo` = aberta pela demonstração, que também a fecha sozinha. Vira `salao` se alguém lançar pedido nela. */
  @Column({ type: 'varchar', length: 10, default: 'salao' })
  source: OrderSource;

  @Column({ name: 'opened_at', type: 'timestamptz' })
  openedAt: Date;

  @Column({ name: 'bill_requested_at', type: 'timestamptz', nullable: true })
  billRequestedAt: Date | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  /** Quando a mesa ficou livre: no pagamento, ou depois, quando o último pedido foi entregue ou cancelado. */
  @Column({ name: 'released_at', type: 'timestamptz', nullable: true })
  releasedAt: Date | null;

  /** Valores gravados no pagamento (antes disso o consumo é calculado a partir dos pedidos). */
  @Column({ name: 'service_fee', type: 'boolean', nullable: true })
  serviceFee: boolean | null;

  @Column({ name: 'subtotal_cents', type: 'int', nullable: true })
  subtotalCents: number | null;

  @Column({ name: 'discount_cents', type: 'int', default: 0 })
  discountCents: number;

  @Column({ name: 'discount_reason', type: 'varchar', length: 200, nullable: true })
  discountReason: string | null;

  @Column({ name: 'service_cents', type: 'int', nullable: true })
  serviceCents: number | null;

  @Column({ name: 'total_cents', type: 'int', nullable: true })
  totalCents: number | null;

  /** Planejamento da demonstração: quando a conta passa a "fechando" e quando é paga. */
  @Column({ name: 'auto_bill_at', type: 'timestamptz', nullable: true })
  autoBillAt: Date | null;

  @Column({ name: 'auto_close_at', type: 'timestamptz', nullable: true })
  autoCloseAt: Date | null;

  @OneToMany(() => Order, (order) => order.account)
  orders: Relation<Order>[];

  @OneToMany(() => AccountPayment, (p) => p.account, { cascade: true })
  payments: Relation<AccountPayment>[];
}
