/**
 * Compares the live schema of two databases column-by-column and reports drift.
 *
 * Catches the class of bug where a database's actual tables diverge from what
 * the committed migrations describe — e.g. someone ran `drizzle-kit push` or a
 * manual ALTER directly against one environment instead of generating and
 * applying a migration. `npm run migrate` only checks a database against its
 * own tracking table; it can't tell you dev and prod disagree with each other.
 *
 * Usage:
 *   npx tsx scripts/check-db-sync.ts <envFileA> <envFileB>
 *   npx tsx scripts/check-db-sync.ts .env .env.prod-backup
 *
 * Each file must define DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME.
 * Read-only — never writes to either database.
 */

import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

type ColumnRow = {
  TABLE_NAME: string;
  COLUMN_NAME: string;
  COLUMN_TYPE: string;
  IS_NULLABLE: string;
  COLUMN_DEFAULT: string | null;
  EXTRA: string;
};

function loadEnvFile(path: string) {
  const parsed = dotenv.parse(fs.readFileSync(path));
  for (const key of ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']) {
    if (!parsed[key]) throw new Error(`${path} is missing ${key}`);
  }
  return parsed;
}

async function fetchSchema(env: Record<string, string>) {
  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  });
  const [tables] = await conn.query<mysql.RowDataPacket[]>(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
    [env.DB_NAME],
  );
  const [columns] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, ORDINAL_POSITION`,
    [env.DB_NAME],
  );
  await conn.end();
  return {
    dbName: env.DB_NAME,
    tables: new Set(tables.map((t) => t.TABLE_NAME as string)),
    columns: columns as unknown as ColumnRow[],
  };
}

function key(c: ColumnRow) {
  return `${c.TABLE_NAME}.${c.COLUMN_NAME}`;
}

async function main() {
  const [fileA, fileB] = process.argv.slice(2);
  if (!fileA || !fileB) {
    console.error('Usage: npx tsx scripts/check-db-sync.ts <envFileA> <envFileB>');
    process.exit(1);
  }

  const [schemaA, schemaB] = await Promise.all([
    fetchSchema(loadEnvFile(fileA)),
    fetchSchema(loadEnvFile(fileB)),
  ]);

  const mapA = new Map(schemaA.columns.map((c) => [key(c), c]));
  const mapB = new Map(schemaB.columns.map((c) => [key(c), c]));

  const tablesOnlyInA = [...schemaA.tables].filter((t) => !schemaB.tables.has(t));
  const tablesOnlyInB = [...schemaB.tables].filter((t) => !schemaA.tables.has(t));
  const columnsOnlyInA = [...mapA.keys()].filter((k) => !mapB.has(k));
  const columnsOnlyInB = [...mapB.keys()].filter((k) => !mapA.has(k));

  const mismatches: string[] = [];
  for (const [k, a] of mapA) {
    const b = mapB.get(k);
    if (!b) continue;
    if (
      a.COLUMN_TYPE !== b.COLUMN_TYPE ||
      a.IS_NULLABLE !== b.IS_NULLABLE ||
      String(a.COLUMN_DEFAULT) !== String(b.COLUMN_DEFAULT) ||
      a.EXTRA !== b.EXTRA
    ) {
      mismatches.push(`${k}: ${schemaA.dbName}=${JSON.stringify(a)} vs ${schemaB.dbName}=${JSON.stringify(b)}`);
    }
  }

  const label = `${schemaA.dbName} (${fileA})  vs  ${schemaB.dbName} (${fileB})`;
  console.log(`\n${label}\n${'='.repeat(label.length)}`);
  console.log(`Tables only in ${schemaA.dbName}: ${tablesOnlyInA.length ? tablesOnlyInA.join(', ') : '(none)'}`);
  console.log(`Tables only in ${schemaB.dbName}: ${tablesOnlyInB.length ? tablesOnlyInB.join(', ') : '(none)'}`);
  console.log(`Columns only in ${schemaA.dbName}: ${columnsOnlyInA.length ? columnsOnlyInA.join(', ') : '(none)'}`);
  console.log(`Columns only in ${schemaB.dbName}: ${columnsOnlyInB.length ? columnsOnlyInB.join(', ') : '(none)'}`);
  console.log(`Column definition mismatches: ${mismatches.length}`);
  mismatches.forEach((m) => console.log('  ' + m));

  const drift = tablesOnlyInA.length + tablesOnlyInB.length + columnsOnlyInA.length + columnsOnlyInB.length + mismatches.length;
  if (drift > 0) {
    console.log(`\n${drift} difference(s) found. If these aren't explained by in-progress, not-yet-migrated work, investigate before trusting either environment as a stand-in for the other.`);
    process.exitCode = 1;
  } else {
    console.log('\nNo drift found.');
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
