import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Conta paga com pedido ainda na cozinha: status `aguardando` ("paga · aguardando entrega").
 * A mesa continua ocupada (não abre conta nova) até o último pedido ser entregue ou cancelado;
 * aí a conta vira `paga` e `released_at` guarda quando a mesa ficou livre.
 *
 * Compatível com a API anterior (que pode rodar entre esta migração e o deploy): só passa a aceitar
 * mais valores, e `released_at` é opcional para contas `paga`.
 */
export class AccountAwaitingDelivery1766016000000 implements MigrationInterface {
  name = 'AccountAwaitingDelivery1766016000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "accounts" ADD "released_at" timestamptz`);
    await queryRunner.query(`UPDATE "accounts" SET "released_at" = "closed_at" WHERE "status" = 'paga'`);

    await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "CHK_accounts_status"`);
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_status" CHECK ("status" IN ('aberta','fechando','aguardando','paga'))`,
    );
    // Conta paga (com ou sem entrega pendente) sempre tem horário e valores; as outras nunca têm horário de pagamento.
    await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "CHK_accounts_paid"`);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_paid" CHECK (
        ("status" IN ('aguardando','paga')) = ("closed_at" IS NOT NULL)
        AND ("status" NOT IN ('aguardando','paga') OR ("total_cents" IS NOT NULL AND "subtotal_cents" IS NOT NULL
                                                      AND "service_cents" IS NOT NULL AND "service_fee" IS NOT NULL))
      )`);
    // Só a conta já liberada tem horário de liberação.
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_released" CHECK ("released_at" IS NULL OR "status" = 'paga')`,
    );

    // Uma conta ativa por mesa: a mesa aguardando a entrega também não abre conta nova.
    await queryRunner.query(`DROP INDEX "UQ_accounts_active_table"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_accounts_active_table" ON "accounts" ("table_number") WHERE "status" IN ('aberta','fechando','aguardando')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Contas aguardando a entrega voltam a ser simplesmente pagas.
    await queryRunner.query(`UPDATE "accounts" SET "status" = 'paga' WHERE "status" = 'aguardando'`);
    await queryRunner.query(`DROP INDEX "UQ_accounts_active_table"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_accounts_active_table" ON "accounts" ("table_number") WHERE "status" IN ('aberta','fechando')`,
    );
    await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "CHK_accounts_released"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "CHK_accounts_paid"`);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_paid" CHECK (
        ("status" = 'paga') = ("closed_at" IS NOT NULL)
        AND ("status" <> 'paga' OR ("total_cents" IS NOT NULL AND "subtotal_cents" IS NOT NULL
                                    AND "service_cents" IS NOT NULL AND "service_fee" IS NOT NULL))
      )`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "CHK_accounts_status"`);
    await queryRunner.query(`ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_status" CHECK ("status" IN ('aberta','fechando','paga'))`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "released_at"`);
  }
}
