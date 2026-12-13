import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { Station } from '@kitchenflow/shared';

@Entity({ name: 'menu_items' })
export class MenuItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Chave fixa do item no cardápio da demo (ex.: "hamburguer"). */
  @Column({ type: 'varchar', length: 40, unique: true, nullable: true })
  key: string | null;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 20 })
  station: Station;

  /** Tempo-alvo de preparo, em minutos. */
  @Column({ name: 'target_minutes', type: 'int' })
  targetMinutes: number;

  @Column({ name: 'price_cents', type: 'int' })
  priceCents: number;

  /** Faz parte do cardápio (false = item retirado). */
  @Column({ type: 'boolean', default: true })
  active: boolean;

  /** Disponível agora (false = esgotado). Diferente de `active`: o item continua aparecendo, só não pode ser pedido. */
  @Column({ type: 'boolean', default: true })
  available: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
