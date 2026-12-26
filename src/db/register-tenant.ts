import 'dotenv/config';
import mysql from 'mysql2/promise';
import { masterPool } from '../config/masterDb';
import { mysqlTls } from '../config/mysqlTls';
import { mongoUri } from '../config/mongodb';
import { EMPLOYEE_CODE_PREFIX } from '../pkg/employeeCode';
import * as tenantRepo from '../repositories/tenant.repository';
import * as tenantService from '../services/tenant.service';

// Adds the company whose database is in DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME
// to the master database. Only reads from that database. For the original company, whose
// chat (MONGODB_URI) and uploaded files stay where they are. New companies: create-tenant.ts.
const [slug, name] = process.argv.slice(2);

if (!slug || !name) {
  console.error('Usage: npm run master:register -- <slug> "<Company name>"');
  process.exit(1);
}

(async () => {
  const url = process.env.FRONTEND_URL?.replace(/\/+$/, '');
  if (!url) throw new Error('Set FRONTEND_URL to the address of the site');
  if (await tenantRepo.findOriginal()) throw new Error('The original company is already registered. Use npm run master:create for a new one.');

  const connection = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || '',
  };
  // Fail here rather than on the company's first request.
  const check = await mysql.createConnection({ ...connection, ssl: mysqlTls(connection.host) });
  await check.query('SELECT 1 FROM employees LIMIT 1');
  await check.end();

  const id = await tenantService.register({
    slug,
    name,
    url,
    ...connection,
    mongoDb: new URL(mongoUri()).pathname.slice(1) || 'test', // MongoDB's own default name
    storageFolder: '',
    employeeCodePrefix: EMPLOYEE_CODE_PREFIX,
  });
  console.log(`Registered "${name}" as ${slug} (id ${id}) → database ${connection.database}`);
  await masterPool.end();
})().catch((err) => {
  console.error('Could not register the company:', err.cause?.message ?? err.message);
  process.exit(1);
});
