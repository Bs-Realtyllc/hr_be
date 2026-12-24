import path from 'path';
import type { RowDataPacket } from 'mysql2/promise';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { db, pool } from '../config/database';
import journal from '../../drizzle/migrations/meta/_journal.json';

/** Migrates the current company's database (the only one when MULTI_TENANT is off). */
export async function migrateDatabase() {
  await migrate(db, { migrationsFolder: path.join(__dirname, '../../drizzle/migrations') });

  // drizzle's migrator only compares the single newest tracking row's created_at against
  // each migration's folder timestamp, so a row with a bad (e.g. hand-edited) timestamp can
  // make every later migration silently no-op while migrate() still reports success. Verify
  // every journal entry's timestamp actually made it into the tracking table before trusting it.
  const [rows] = await pool.query<RowDataPacket[]>('SELECT created_at FROM __drizzle_migrations');
  const appliedTimestamps = new Set(rows.map((row) => Number(row.created_at)));
  const missing = journal.entries.filter((entry) => !appliedTimestamps.has(entry.when));
  if (missing.length > 0) {
    const tags = missing.map((entry) => entry.tag).join(', ');
    throw new Error(
      `Migration tracking is out of sync with the journal — never actually applied: ${tags}. ` +
        `Check __drizzle_migrations for a row with a bad created_at before re-running.`,
    );
  }
}
