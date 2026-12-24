import 'dotenv/config';
import path from 'path';
import mysql from 'mysql2/promise';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { masterDb, masterDbConfig, masterPool } from '../config/masterDb';

// Creates the master database if needed and applies drizzle/master/migrations to it.
(async () => {
  const { database, ...server } = masterDbConfig();
  const bootstrap = await mysql.createConnection(server);
  await bootstrap.query('CREATE DATABASE IF NOT EXISTS ??', [database]);
  await bootstrap.end();

  await migrate(masterDb, { migrationsFolder: path.join(__dirname, '../../drizzle/master/migrations') });
  console.log(`Master database "${database}" is up to date`);
  await masterPool.end();
})().catch((err) => {
  console.error('Master database migration failed:', err.cause?.message ?? err.message);
  process.exit(1);
});
