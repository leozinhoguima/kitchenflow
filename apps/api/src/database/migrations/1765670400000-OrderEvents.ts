import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Monta o histórico dos pedidos que já existiam, a partir dos horários gravados no pedido.
 * Não dá para saber quem avançou cada um; usa a origem do pedido.
 */
export const BACKFILL_ORDER_EVENTS_SQL = `
      INSERT INTO "order_events" ("order_id", "from_status", "to_status", "origin", "created_at")
      SELECT o.id, e.from_status, e.to_status, CASE o.source WHEN 'demo' THEN 'demo' ELSE 'app' END, e.at
        FROM "orders" o
        CROSS JOIN LATERAL (VALUES
          (1, NULL,         'novo',       o.created_at),
          (2, 'novo',       'preparando', o.started_at),
          (3, 'preparando', 'pronto',     o.ready_at),
          (4, 'pronto',     'entregue',   o.delivered_at)
        ) AS e(step, from_status, to_status, at)
       WHERE e.at IS NOT NULL
       ORDER BY e.at, o.id, e.step`;

/** Histórico de status dos pedidos. */
export class OrderEvents1765670400000 implements MigrationInterface {
  name = 'OrderEvents1765670400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "order_events" (
        "id" bigint GENERATED ALWAYS AS IDENTITY,
        "order_id" uuid NOT NULL,
        "from_status" varchar(20),
        "to_status" varchar(20) NOT NULL,
        "reason" varchar(200),
        "origin" varchar(10) NOT NULL,
        "created_at" timestamptz NOT NULL,
        CONSTRAINT "PK_order_events" PRIMARY KEY ("id"),
        CONSTRAINT "FK_order_events_order" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_order_events_from" CHECK ("from_status" IN ('novo','preparando','pronto','entregue')),
        CONSTRAINT "CHK_order_events_to" CHECK ("to_status" IN ('novo','preparando','pronto','entregue')),
        CONSTRAINT "CHK_order_events_origin" CHECK ("origin" IN ('app','demo'))
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_order_events_order_created" ON "order_events" ("order_id", "created_at")`);

    // Pedidos que já existem: reconstrói o histórico a partir dos horários gravados no pedido.
    await queryRunner.query(BACKFILL_ORDER_EVENTS_SQL);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "order_events"`);
  }
}
