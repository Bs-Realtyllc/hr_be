import 'dotenv/config';
import path from 'path';
import mysql from 'mysql2/promise';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { pool } from '../config/database';
import { maintainLogPartitions } from '../pkg/maintainLogPartitions';
import journal from '../../drizzle/migrations/meta/_journal.json';

const migrationsFolder = path.join(__dirname, '../../drizzle/migrations');

// Set while a migration runs, so the error handler can name the file and statement that failed.
let currentFile: string | null = null;
let currentStatement: string | null = null;

// Same rules as drizzle's migrate() (drizzle-orm mysql-core dialect): read the files with drizzle's
// own reader so hash/created_at match, and apply every migration whose journal `when` is newer
// than the newest tracking row. Done here instead of calling migrate() so each file can be logged
// as it runs, and each migration commits on its own (MySQL DDL auto-commits anyway).
async function runMigrations() {
  const migrations = readMigrationFiles({ migrationsFolder });
  const [lastRows] = await pool.query<mysql.RowDataPacket[]>(
    'SELECT created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1',
  );
  const lastApplied = lastRows.length ? Number(lastRows[0].created_at) : null;
  const pending = migrations
    .map((migration, i) => ({ ...migration, file: `${journal.entries[i].tag}.sql` }))
    .filter((migration) => lastApplied === null || lastApplied < migration.folderMillis);

  if (pending.length === 0) {
    console.log('no pending migrations');
    return;
  }
  console.log(`${pending.length} pending migration(s)`);

  const conn = await pool.getConnection();
  try {
    for (const migration of pending) {
      currentFile = migration.file;
      const started = Date.now();
      console.log(`running ${migration.file} ...`);
      await conn.beginTransaction();
      for (const statement of migration.sql) {
        currentStatement = statement;
        await conn.query(statement);
      }
      currentStatement = null;
      await conn.query(
        'INSERT INTO __drizzle_migrations (hash, created_at, migration_file_name) VALUES (?, ?, ?)',
        [migration.hash, migration.folderMillis, migration.file],
      );
      await conn.commit();
      console.log(`applied ${migration.file} (${Date.now() - started} ms)`);
    }
    currentFile = null;
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

// drizzle's tracking table only stores a hash and created_at (the migration's journal `when`,
// not when it ran). Create it up front with two readable extras; drizzle's own
// `create table if not exists` then no-ops, and its insert names its columns, so they don't interfere.
async function ensureTrackingColumns() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id serial PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint,
      migration_file_name varchar(255) NULL,
      migration_applied_date datetime NULL DEFAULT CURRENT_TIMESTAMP
    )`);
  const [cols] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '__drizzle_migrations'`,
  );
  const existing = new Set(cols.map((col) => col.COLUMN_NAME));
  if (!existing.has('migration_file_name')) {
    await pool.query('ALTER TABLE __drizzle_migrations ADD COLUMN migration_file_name varchar(255) NULL');
  }
  if (!existing.has('migration_applied_date')) {
    // Add without a default first so rows applied before this column existed stay NULL
    // (their real apply time is unknown) instead of all getting today's date.
    await pool.query('ALTER TABLE __drizzle_migrations ADD COLUMN migration_applied_date datetime NULL');
    await pool.query(
      'ALTER TABLE __drizzle_migrations ALTER COLUMN migration_applied_date SET DEFAULT (CURRENT_TIMESTAMP)',
    );
  }
}

// Map each tracking row to its file via the journal (row created_at === entry.when).
async function fillMigrationFileNames() {
  for (const entry of journal.entries) {
    await pool.query(
      'UPDATE __drizzle_migrations SET migration_file_name = ? WHERE created_at = ? AND migration_file_name IS NULL',
      [`${entry.tag}.sql`, entry.when],
    );
  }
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

  await ensureTrackingColumns();
  await runMigrations();
  await fillMigrationFileNames();

  // The migrator only compares the single newest tracking row's created_at against
  // each migration's folder timestamp, so a row with a bad (e.g. hand-edited) timestamp can
  // make every later migration silently no-op while the run still reports success. Verify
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

  console.log('migrations up to date');
  await pool.end();

  // The log tables have no catch-all partition; bring them up to date right away so a DB
  // migrated after the starting partition hard-coded in 0000_baseline doesn't reject log inserts until the next cron run.
  if (!(await maintainLogPartitions())) process.exitCode = 1;
})().catch((err) => {
  console.error('migration run aborted:', err.message);
  if (currentFile) console.error('failed in migration file:', currentFile);
  if (currentStatement) console.error('failed statement:', currentStatement.trim());
  process.exit(1);
});
