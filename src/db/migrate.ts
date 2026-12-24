import 'dotenv/config';
import path from 'path';
import mysql from 'mysql2/promise';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { db, pool } from '../config/database';
import { masterPool } from '../config/masterDb';
import { MULTI_TENANT } from '../config/tenancy';
import { closeTenantDbs } from '../config/tenantDb';
import { maintainAllLogPartitions } from '../pkg/maintainLogPartitions';
import { forEachTenant } from '../services/tenant.service';
import journal from '../../drizzle/migrations/meta/_journal.json';

async function createDatabase() {
  const bootstrap = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });
  await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME}\``);
  await bootstrap.end();
}

/** Migrates the current company's database (the only one when MULTI_TENANT is off). */
async function migrateDatabase() {
  await migrate(db, { migrationsFolder: path.join(__dirname, '../../drizzle/migrations') });

  // drizzle's migrator only compares the single newest tracking row's created_at against
  // each migration's folder timestamp, so a row with a bad (e.g. hand-edited) timestamp can
  // make every later migration silently no-op while migrate() still reports success. Verify
  // every journal entry's timestamp actually made it into the tracking table before trusting it.
  const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT created_at FROM __drizzle_migrations');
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

(async () => {
  // With MULTI_TENANT on, each company's database already exists.
  if (!MULTI_TENANT) await createDatabase();
  await forEachTenant(migrateDatabase);

  console.log('drizzle-kit migrations applied');
  if (MULTI_TENANT) await closeTenantDbs();
  else await pool.end();

  // The log tables have no catch-all partition; bring them up to date right away so a DB
  // migrated after the dates hard-coded in 0018 doesn't reject log inserts until the next cron run.
  if (!(await maintainAllLogPartitions())) process.exitCode = 1;
  if (MULTI_TENANT) await masterPool.end();
})().catch((err) => {
  console.error('drizzle-kit migration run aborted:', err.message);
  if (err.cause) console.error('caused by:', err.cause.message ?? err.cause);
  process.exit(1);
});
