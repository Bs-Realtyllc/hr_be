import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { db, pool } from '../config/database';
import { maintainLogPartitions } from '../pkg/maintainLogPartitions';
import journal from '../../drizzle/migrations/meta/_journal.json';

const migrationsFolder = path.join(__dirname, '../../drizzle/migrations');

// drizzle's error only carries the failing statement, so look up which migration file(s) contain it.
function findMigrationFiles(query: string): string[] {
  return journal.entries
    .map((entry) => `${entry.tag}.sql`)
    .filter((file) => fs.readFileSync(path.join(migrationsFolder, file), 'utf8').includes(query));
}

(async () => {
  const bootstrap = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });
  await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME}\``);
  await bootstrap.end();

  await migrate(db, { migrationsFolder });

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

  console.log('drizzle-kit migrations applied');
  await pool.end();

  // The log tables have no catch-all partition; bring them up to date right away so a DB
  // migrated after the dates hard-coded in 0018 doesn't reject log inserts until the next cron run.
  if (!(await maintainLogPartitions())) process.exitCode = 1;
})().catch((err) => {
  console.error('drizzle-kit migration run aborted:', err.message);
  if (err.query) {
    const files = findMigrationFiles(err.query);
    console.error('failed in migration file:', files.length ? files.join(', ') : '(not found)');
  }
  if (err.cause) console.error('caused by:', err.cause.message ?? err.cause);
  process.exit(1);
});
