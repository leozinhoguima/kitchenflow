import { MigrationInterface, QueryRunner } from 'typeorm';

const OLD_STATUSES = `'novo','preparando','pronto','entregue'`;
const NEW_STATUSES = `'novo','preparando','pronto','entregue','cancelado'`;

/** Cancelamento de pedidos: novo status, horário, justificativa e regras de consistência no banco. */
export class CancelOrders1765756800000 implements MigrationInterface {
  name = 'CancelOrders1765756800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" ADD "cancelled_at" timestamptz`);
    await queryRunner.query(`ALTER TABLE "orders" ADD "cancel_reason" varchar(200)`);
    await this.replaceStatusChecks(queryRunner, NEW_STATUSES);
    // Pedido cancelado sempre tem horário e justificativa; os outros nunca têm.
    await queryRunner.query(`
      ALTER TABLE "orders" ADD CONSTRAINT "CHK_orders_cancel" CHECK (
        ("status" = 'cancelado') = ("cancelled_at" IS NOT NULL)
        AND ("cancelled_at" IS NULL) = ("cancel_reason" IS NULL)
      )`);
    // O evento de cancelamento sempre traz a justificativa.
    await queryRunner.query(`
      ALTER TABLE "order_events" ADD CONSTRAINT "CHK_order_events_cancel_reason"
        CHECK ("to_status" <> 'cancelado' OR "reason" IS NOT NULL)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "order_events" DROP CONSTRAINT "CHK_order_events_cancel_reason"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP CONSTRAINT "CHK_orders_cancel"`);
    // Sem o status "cancelado", os pedidos cancelados (e o histórico deles) não cabem mais.
    await queryRunner.query(`DELETE FROM "orders" WHERE "status" = 'cancelado'`);
    await this.replaceStatusChecks(queryRunner, OLD_STATUSES);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "cancel_reason"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "cancelled_at"`);
  }

  private async replaceStatusChecks(queryRunner: QueryRunner, statuses: string): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP CONSTRAINT "CHK_orders_status"`);
    await queryRunner.query(`ALTER TABLE "orders" ADD CONSTRAINT "CHK_orders_status" CHECK ("status" IN (${statuses}))`);
    for (const col of ['from', 'to']) {
      await queryRunner.query(`ALTER TABLE "order_events" DROP CONSTRAINT "CHK_order_events_${col}"`);
      await queryRunner.query(
        `ALTER TABLE "order_events" ADD CONSTRAINT "CHK_order_events_${col}" CHECK ("${col}_status" IN (${statuses}))`,
      );
    }
  }
}
