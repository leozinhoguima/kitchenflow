import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import type { PaymentMethod } from '@kitchenflow/shared';
import { Account } from './account.entity.js';

/** Um lançamento do pagamento da conta (a conta pode ser paga com várias formas). */
@Entity({ name: 'account_payments' })
export class AccountPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_account_payments_account')
  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, (a) => a.payments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Relation<Account>;

  @Column({ type: 'varchar', length: 10 })
  method: PaymentMethod;

  /** Quanto este lançamento abateu da conta. */
  @Column({ name: 'amount_cents', type: 'int' })
  amountCents: number;

  /** Só dinheiro: valor entregue pelo cliente e troco. */
  @Column({ name: 'received_cents', type: 'int', nullable: true })
  receivedCents: number | null;

  @Column({ name: 'change_cents', type: 'int', nullable: true })
  changeCents: number | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
