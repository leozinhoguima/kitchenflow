import { MigrationInterface, QueryRunner } from 'typeorm';

/** Disponibilidade dos itens do cardápio (esgotado / disponível). */
export class MenuAvailability1765843200000 implements MigrationInterface {
  name = 'MenuAvailability1765843200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "menu_items" ADD "available" boolean NOT NULL DEFAULT true`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN "available"`);
  }
}
