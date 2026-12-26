import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import { z } from 'zod';
import { masterDbConfig } from '../config/masterDb';
import { MULTI_TENANT } from '../config/tenancy';
import type { TenantConnection } from '../config/tenantDb';
import { migrateDatabase } from '../db/migrateDatabase';
import { DmMessage } from '../db/mongo/dmMessage';
import { emailDomain } from '../dtos/auth.dto';
import { toCreateInput } from '../dtos/employee.dto';
import { maintainLogPartitions } from '../pkg/maintainLogPartitions';
import { runAsTenant } from '../pkg/requestContext';
import { bindAndValidate } from '../pkg/validation';
import * as companySettingsRepo from '../repositories/companySettings.repository';
import * as employeeRepo from '../repositories/employee.repository';
import * as leaveBalanceRepo from '../repositories/leaveBalance.repository';
import * as signInDomainRepo from '../repositories/signInDomain.repository';
import * as tenantService from './tenant.service';

const inputSchema = z.object({
  slug: z.string(),
  name: z.string().trim().min(1).max(150),
  adminName: z.string().trim().min(1).max(100),
  adminEmail: z.string().trim().toLowerCase().email().max(150),
});
export type CreateCompanyInput = z.infer<typeof inputSchema>;

async function createAdmin(name: string, email: string, password: string) {
  const today = new Date().toISOString();
  const input = toCreateInput({ name, email, role: 'admin', status: 'active', start_date: today.slice(0, 10) });
  const { id } = await employeeRepo.create(input);
  await leaveBalanceRepo.seed(id, Number(today.slice(0, 4)));
  await employeeRepo.updatePasswordHash(id, await bcrypt.hash(password, 10));
}

/**
 * Creates a company: its own database, a database user that can reach nothing else, the
 * tables and default settings, and one admin. It is listed last, so nobody can reach it
 * half-finished; if a step fails, the database and user made here are removed again.
 * Returns the admin's first password, which is not stored anywhere.
 */
export async function createCompany(input: CreateCompanyInput) {
  if (!MULTI_TENANT) throw new Error('Set MULTI_TENANT=true to create companies');
  const pattern = process.env.TENANT_URL_PATTERN?.replace(/\/+$/, '');
  if (!pattern?.includes('{slug}')) throw new Error('Set TENANT_URL_PATTERN, for example https://{slug}.example.com');
  const { slug, name, adminName, adminEmail } = bindAndValidate(inputSchema, input);
  await tenantService.assertSlugAvailable(slug);

  // Slugs have no underscores, so two companies can never end up with the same names.
  const key = slug.replace(/-/g, '_');
  const database = `${process.env.TENANT_DB_PREFIX || 'hr_tenant_'}${key}`;
  const { host, port, ssl, user, password } = masterDbConfig();
  const tenant: Omit<TenantConnection, 'id'> = {
    slug,
    name,
    url: pattern.replace('{slug}', slug),
    host,
    port,
    database,
    user: `${process.env.TENANT_DB_USER_PREFIX || 't_'}${key}`,
    password: crypto.randomBytes(24).toString('base64url'),
    mongoDb: database,
    storageFolder: slug,
    employeeCodePrefix: `${slug.replace(/-/g, '').slice(0, 8).toUpperCase()}-`,
  };

  const server = await mysql.createConnection({
    host,
    port,
    ssl,
    user: process.env.PROVISION_DB_USER || user,
    password: process.env.PROVISION_DB_USER ? process.env.PROVISION_DB_PASSWORD : password,
  });
  const undo: (() => Promise<unknown>)[] = [];
  try {
    // No IF NOT EXISTS: something that is already there is never taken over, or removed below.
    await server.query('CREATE DATABASE ??', [tenant.database]);
    undo.push(() => server.query('DROP DATABASE ??', [tenant.database]));
    await server.query("CREATE USER ?@'%' IDENTIFIED BY ?", [tenant.user, tenant.password]);
    undo.push(() => server.query("DROP USER ?@'%'", [tenant.user]));
    // In GRANT, an unescaped _ matches any character, and so other companies' databases.
    await server.query(`GRANT ALL PRIVILEGES ON \`${tenant.database.replace(/_/g, '\\_')}\`.* TO ?@'%'`, [tenant.user]);

    const adminPassword = crypto.randomBytes(12).toString('base64url');
    await runAsTenant({ ...tenant, id: 0 }, async () => {
      await migrateDatabase();
      if (!(await maintainLogPartitions())) throw new Error('Could not prepare the log tables');
      await DmMessage.createIndexes(); // fails here if MongoDB does not allow this database

      await companySettingsRepo.setName(name);
      // The migrations add the original company's domains.
      for (const { domain } of await signInDomainRepo.findAll()) await signInDomainRepo.remove(domain);
      await signInDomainRepo.add(emailDomain(adminEmail), null);
      await createAdmin(adminName, adminEmail, adminPassword);
    });

    const id = await tenantService.register(tenant);
    return { id, url: tenant.url, database: tenant.database, adminPassword };
  } catch (err) {
    for (const step of undo.reverse()) {
      await step().catch((e) => console.error('[tenant] Clean-up failed:', e.message));
    }
    throw err;
  } finally {
    await server.end();
  }
}
