import { MigrationInterface, QueryRunner } from 'typeorm';

/** Colunas da "cozinha virtual" da demonstração e chave fixa dos itens do cardápio. */
export class DemoAutomation1765584000000 implements MigrationInterface {
  name = 'DemoAutomation1765584000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "menu_items" ADD "key" varchar(40)`);
    await queryRunner.query(`ALTER TABLE "menu_items" ADD CONSTRAINT "UQ_menu_items_key" UNIQUE ("key")`);

    await queryRunner.query(`ALTER TABLE "orders" ADD "auto_start_at" timestamptz`);
    await queryRunner.query(`ALTER TABLE "orders" ADD "auto_ready_at" timestamptz`);
    await queryRunner.query(`ALTER TABLE "orders" ADD "auto_deliver_at" timestamptz`);
    await queryRunner.query(`CREATE INDEX "IDX_orders_source_status" ON "orders" ("source", "status")`);

    await queryRunner.query(`ALTER TABLE "demo_state" ADD "next_order_at" timestamptz`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "demo_state" DROP COLUMN "next_order_at"`);
    await queryRunner.query(`DROP INDEX "IDX_orders_source_status"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "auto_deliver_at"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "auto_ready_at"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "auto_start_at"`);
    await queryRunner.query(`ALTER TABLE "menu_items" DROP CONSTRAINT "UQ_menu_items_key"`);
    await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN "key"`);
  }
}
