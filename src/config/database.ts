import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { MULTI_TENANT } from './tenancy';
import { perTenant } from './tenantDb';

const createSinglePool = () => mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'hr_platform',
  socketPath: process.env.DB_SOCKET_PATH,
  waitForConnections: true,
  connectionLimit: 10,
  timezone: '+00:00',
});

// With MULTI_TENANT on, both of these reach the current company's database on every use.
export const pool = MULTI_TENANT ? perTenant('pool') : createSinglePool();

export const db = MULTI_TENANT ? perTenant('db') : drizzle(pool, { mode: 'default' });

export default db;
