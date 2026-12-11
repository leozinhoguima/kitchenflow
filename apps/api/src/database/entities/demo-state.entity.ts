import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Linha única (id = 1) com o controle da demonstração. */
@Entity({ name: 'demo_state' })
export class DemoState {
  @PrimaryColumn({ type: 'int' })
  id: number;

  /** Dia (em America/Sao_Paulo) do último reset dos dados da demo. */
  @Column({ name: 'seed_date', type: 'date', nullable: true })
  seedDate: string | null;

  /** Último pedido automático gerado. */
  @Column({ name: 'last_generated_at', type: 'timestamptz', nullable: true })
  lastGeneratedAt: Date | null;

  /** Quando deve chegar o próximo pedido automático. */
  @Column({ name: 'next_order_at', type: 'timestamptz', nullable: true })
  nextOrderAt: Date | null;
}
