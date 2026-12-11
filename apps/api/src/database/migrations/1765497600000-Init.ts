import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1765497600000 implements MigrationInterface {
  name = 'Init1765497600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "menu_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "description" varchar(255),
        "station" varchar(20) NOT NULL,
        "target_minutes" int NOT NULL,
        "price_cents" int NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_menu_items" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_menu_items_station" CHECK ("station" IN ('chapa','fritura','saladas','bebidas','sobremesas')),
        CONSTRAINT "CHK_menu_items_target" CHECK ("target_minutes" > 0)
      )`);

    await queryRunner.query(`
      CREATE TABLE "orders" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "number" SERIAL NOT NULL,
        "table_number" int NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'novo',
        "notes" text,
        "source" varchar(10) NOT NULL DEFAULT 'salao',
        "target_minutes" int NOT NULL,
        "created_at" timestamptz NOT NULL,
        "started_at" timestamptz,
        "ready_at" timestamptz,
        "delivered_at" timestamptz,
        CONSTRAINT "PK_orders" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_orders_number" UNIQUE ("number"),
        CONSTRAINT "CHK_orders_status" CHECK ("status" IN ('novo','preparando','pronto','entregue')),
        CONSTRAINT "CHK_orders_source" CHECK ("source" IN ('salao','demo'))
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_orders_status" ON "orders" ("status")`);
    await queryRunner.query(`CREATE INDEX "IDX_orders_created_at" ON "orders" ("created_at")`);

    await queryRunner.query(`
      CREATE TABLE "order_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL,
        "menu_item_id" uuid NOT NULL,
        "quantity" int NOT NULL DEFAULT 1,
        "notes" varchar(255),
        "station" varchar(20) NOT NULL,
        "target_minutes" int NOT NULL,
        CONSTRAINT "PK_order_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_order_items_order" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_order_items_menu_item" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_order_items_quantity" CHECK ("quantity" > 0)
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_order_items_order_id" ON "order_items" ("order_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_order_items_station" ON "order_items" ("station")`);

    await queryRunner.query(`
      CREATE TABLE "demo_state" (
        "id" int NOT NULL,
        "seed_date" date,
        "last_generated_at" timestamptz,
        CONSTRAINT "PK_demo_state" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`INSERT INTO "demo_state" ("id") VALUES (1)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "demo_state"`);
    await queryRunner.query(`DROP TABLE "order_items"`);
    await queryRunner.query(`DROP TABLE "orders"`);
    await queryRunner.query(`DROP TABLE "menu_items"`);
  }
}
