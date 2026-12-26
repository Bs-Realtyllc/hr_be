import 'dotenv/config';
import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import { masterPool } from '../config/masterDb';
import { MULTI_TENANT } from '../config/tenancy';
import { closeTenantDbs } from '../config/tenantDb';
import { maintainAllLogPartitions } from '../pkg/maintainLogPartitions';
import { forEachTenant } from '../services/tenant.service';
import { migrateDatabase } from './migrateDatabase';
import { migrateMaster } from './migrateMaster';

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

(async () => {
  // With MULTI_TENANT on, each company's database already exists.
  if (MULTI_TENANT) await migrateMaster();
  else await createDatabase();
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
