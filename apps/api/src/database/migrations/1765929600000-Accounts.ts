import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Contas das mesas (sessão da mesa): abrem no primeiro pedido, juntam os pedidos seguintes e são pagas.
 * Também guarda o preço unitário em cada item do pedido (o cardápio pode mudar depois).
 */
export class Accounts1765929600000 implements MigrationInterface {
  name = 'Accounts1765929600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "accounts" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "table_number" int NOT NULL,
        "status" varchar(10) NOT NULL DEFAULT 'aberta',
        "source" varchar(10) NOT NULL DEFAULT 'salao',
        "opened_at" timestamptz NOT NULL,
        "bill_requested_at" timestamptz,
        "closed_at" timestamptz,
        "service_fee" boolean,
        "subtotal_cents" int,
        "discount_cents" int NOT NULL DEFAULT 0,
        "discount_reason" varchar(200),
        "service_cents" int,
        "total_cents" int,
        "auto_bill_at" timestamptz,
        "auto_close_at" timestamptz,
        CONSTRAINT "PK_accounts" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_accounts_status" CHECK ("status" IN ('aberta','fechando','paga')),
        CONSTRAINT "CHK_accounts_source" CHECK ("source" IN ('salao','demo')),
        -- Conta paga sempre tem horário e valores; as outras nunca têm horário de fechamento.
        CONSTRAINT "CHK_accounts_paid" CHECK (
          ("status" = 'paga') = ("closed_at" IS NOT NULL)
          AND ("status" <> 'paga' OR ("total_cents" IS NOT NULL AND "subtotal_cents" IS NOT NULL
                                      AND "service_cents" IS NOT NULL AND "service_fee" IS NOT NULL))
        ),
        CONSTRAINT "CHK_accounts_discount" CHECK ("discount_cents" >= 0 AND ("discount_cents" = 0 OR "discount_reason" IS NOT NULL))
      )`);
    // Uma conta ativa por mesa, garantido pelo banco (dois tablets abrindo a mesma mesa ao mesmo tempo).
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_accounts_active_table" ON "accounts" ("table_number") WHERE "status" IN ('aberta','fechando')`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_accounts_closed_at" ON "accounts" ("closed_at")`);

    await queryRunner.query(`
      CREATE TABLE "account_payments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_id" uuid NOT NULL,
        "method" varchar(10) NOT NULL,
        "amount_cents" int NOT NULL,
        "received_cents" int,
        "change_cents" int,
        "created_at" timestamptz NOT NULL,
        CONSTRAINT "PK_account_payments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_account_payments_account" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_account_payments_method" CHECK ("method" IN ('dinheiro','pix','debito','credito')),
        CONSTRAINT "CHK_account_payments_amount" CHECK ("amount_cents" > 0),
        -- Valor recebido e troco só existem no dinheiro.
        CONSTRAINT "CHK_account_payments_cash" CHECK (
          ("method" = 'dinheiro') = ("received_cents" IS NOT NULL)
          AND ("received_cents" IS NULL) = ("change_cents" IS NULL)
          AND ("received_cents" IS NULL OR ("received_cents" >= "amount_cents" AND "change_cents" = "received_cents" - "amount_cents"))
        )
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_account_payments_account" ON "account_payments" ("account_id")`);

    await queryRunner.query(`ALTER TABLE "orders" ADD "account_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_orders_account" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_orders_account" ON "orders" ("account_id")`);

    await queryRunner.query(`ALTER TABLE "order_items" ADD "unit_price_cents" int`);
    await queryRunner.query(
      `UPDATE "order_items" i SET "unit_price_cents" = m."price_cents" FROM "menu_items" m WHERE m."id" = i."menu_item_id"`,
    );
    await queryRunner.query(`ALTER TABLE "order_items" ALTER COLUMN "unit_price_cents" SET NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "order_items" DROP COLUMN "unit_price_cents"`);
    await queryRunner.query(`DROP INDEX "IDX_orders_account"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP CONSTRAINT "FK_orders_account"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "account_id"`);
    await queryRunner.query(`DROP TABLE "account_payments"`);
    await queryRunner.query(`DROP TABLE "accounts"`);
  }
}
