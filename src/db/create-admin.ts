import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import 'dotenv/config';
import { MULTI_TENANT } from '../config/tenancy';
import { employeeCode } from '../pkg/employeeCode';

const [name, email, password] = process.argv.slice(2);

if (!name || !email || !password) {
  console.error('Usage: npm run create-admin -- "Full Name" "email@company.com" "Password123"');
  process.exit(1);
}

if (MULTI_TENANT) {
  console.error('With MULTI_TENANT on, npm run master:create makes the first admin of a new company.');
  process.exit(1);
}

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  const existing: any = await conn.query('SELECT id FROM employees WHERE email = ?', [email]);
  if (existing[0].length > 0) {
    console.error(`An employee with email ${email} already exists.`);
    await conn.end();
    process.exit(1);
  }

  const password_hash = await bcrypt.hash(password, 10);
  const [created]: any = await conn.query(`INSERT INTO employees (name, email, role, password_hash, status) VALUES (?, ?, 'admin', ?, 'active')`, [
    name,
    email,
    password_hash,
  ]);
  await conn.query('UPDATE employees SET employee_id = ? WHERE id = ?', [employeeCode(created.insertId), created.insertId]);

  console.log(`Admin account created: ${email}`);
  console.log('You can now log in with this email and the password you provided.');
  await conn.end();
})().catch((err) => {
  console.error('Failed to create admin:', err.message);
  process.exit(1);
});
