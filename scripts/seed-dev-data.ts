/**
 * Loads src/db/seed/dev_data_seed.sql into the database named in .env.
 *
 *   npm run seed:dev            # asks before overwriting
 *   npm run seed:dev -- --yes   # no prompt
 *
 * The seed empties every table it fills, so this REPLACES the data in that database.
 * Run it on a database migrated with the current baseline (`npm run build && npm run migrate`).
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import readline from 'readline/promises';
import mysql from 'mysql2/promise';

const SEED_FILE = path.resolve(__dirname, '../src/db/seed/dev_data_seed.sql');

async function confirm(question: string) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

(async () => {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_HOST || !DB_USER || !DB_NAME) throw new Error('DB_HOST, DB_USER and DB_NAME must be set in .env');

  const target = `${DB_NAME} on ${DB_HOST}${DB_PORT ? `:${DB_PORT}` : ''}`;
  if (!process.argv.includes('--yes')) {
    const ok = await confirm(`This replaces all data in ${target} with the dev seed. Continue? [y/N] `);
    if (!ok) {
      console.log('Aborted.');
      return;
    }
  }

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT ? Number(DB_PORT) : undefined,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    charset: 'utf8mb4',
    multipleStatements: true,
  });

  try {
    const [tables] = await conn.query<mysql.RowDataPacket[]>("SHOW TABLES LIKE 'employees'");
    if (tables.length === 0) {
      throw new Error(`${target} has no employees table: run \`npm run build && npm run migrate\` first`);
    }

    console.log(`Loading ${path.relative(process.cwd(), SEED_FILE)} into ${target}...`);
    await conn.query(fs.readFileSync(SEED_FILE, 'utf8'));
    const [[{ n }]] = await conn.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS n FROM employees');
    console.log(`Dev seed loaded (${n} employees).`);
  } finally {
    await conn.end();
  }
})().catch((err) => {
  console.error('Seeding failed:', err.message);
  process.exit(1);
});
