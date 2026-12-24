import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { mysqlTls } from './mysqlTls';

/** Connection settings for the master database. Falls back to the main MySQL server and user. */
export function masterDbConfig() {
  const host = process.env.MASTER_DB_HOST || process.env.DB_HOST || 'localhost';
  return {
    host,
    ssl: mysqlTls(host),
    port: Number(process.env.MASTER_DB_PORT || process.env.DB_PORT) || 3306,
    user: process.env.MASTER_DB_USER || process.env.DB_USER,
    password: process.env.MASTER_DB_PASSWORD || process.env.DB_PASSWORD,
    database: process.env.MASTER_DB_NAME || 'hr_master',
    timezone: '+00:00',
  };
}

export const masterPool = mysql.createPool({ ...masterDbConfig(), waitForConnections: true, connectionLimit: 3 });

export const masterDb = drizzle(masterPool, { mode: 'default' });
