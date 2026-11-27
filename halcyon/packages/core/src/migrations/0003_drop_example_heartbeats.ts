import { Kysely, sql } from "kysely";

// The scaffold's example table. Its cron job was removed when the Meta ads
// agent replaced it; this drops the table it left behind.
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("example_heartbeats").ifExists().execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("example_heartbeats")
    .addColumn("id", "bigserial", (col) => col.primaryKey())
    .addColumn("message", "text", (col) => col.notNull())
    .addColumn("created_at", "timestamptz", (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}
