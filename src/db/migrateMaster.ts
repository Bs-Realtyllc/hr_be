import path from 'path';
import mysql from 'mysql2/promise';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { masterDb, masterDbConfig } from '../config/masterDb';

/** Creates the master database if needed and applies drizzle/master/migrations to it. */
export async function migrateMaster() {
  const { database, ...server } = masterDbConfig();
  const bootstrap = await mysql.createConnection(server);
  await bootstrap.query('CREATE DATABASE IF NOT EXISTS ??', [database]);
  await bootstrap.end();

  await migrate(masterDb, { migrationsFolder: path.join(__dirname, '../../drizzle/master/migrations') });
  console.log(`Master database "${database}" is up to date`);
}
