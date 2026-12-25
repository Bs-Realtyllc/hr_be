import type { Tenant } from '../../drizzle/master/schema';
import { MULTI_TENANT } from '../config/tenancy';
import type { TenantConnection } from '../config/tenantDb';
import AppError from '../pkg/AppError';
import { runAsTenant } from '../pkg/requestContext';
import { decryptTenantSecret, encryptTenantSecret } from '../pkg/tenantSecret';
import * as tenantRepo from '../repositories/tenant.repository';

export type RegisterTenantInput = Omit<TenantConnection, 'id'>;

// How long a deactivated company or changed password can keep being served.
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { tenant: TenantConnection; expiresAt: number }>();

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{1,28})[a-z0-9]$/;
const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'assets', 'cdn', 'dev', 'ftp', 'hr', 'mail', 'master', 'root', 'smtp',
  'staging', 'static', 'status', 'support', 'test', 'www',
]);

export const isValidSlug = (slug: string) => SLUG_RE.test(slug) && !RESERVED_SLUGS.has(slug);

const toConnection = (row: Tenant): TenantConnection => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  url: row.url,
  host: row.dbHost,
  port: row.dbPort,
  database: row.dbName,
  user: row.dbUser,
  password: decryptTenantSecret(row.dbPassword),
  mongoDb: row.mongoDb,
  storageFolder: row.storageFolder,
  employeeCodePrefix: row.employeeCodePrefix,
});

/** Looks up an active company by subdomain. Throws 404 when there is none. */
export async function resolve(slug: string): Promise<TenantConnection> {
  // Checked before the lookup, so junk hostnames never reach the database.
  if (!isValidSlug(slug)) throw new AppError('Company not found', 404);

  const cached = cache.get(slug);
  if (cached && cached.expiresAt > Date.now()) return cached.tenant;

  let row;
  try {
    row = await tenantRepo.findBySlug(slug);
  } catch (err: any) {
    // Master database unreachable: keep serving companies we already know.
    if (!cached) throw err;
    console.error(`[tenant] Master database lookup failed, using the last known settings for "${slug}":`, err.message);
    return cached.tenant;
  }

  if (!row?.isActive) {
    cache.delete(slug);
    throw new AppError('Company not found', 404);
  }

  const tenant = toConnection(row);
  cache.set(slug, { tenant, expiresAt: Date.now() + CACHE_TTL_MS });
  return tenant;
}

/**
 * Runs a job once per active company, or just once when MULTI_TENANT is off. Every company
 * gets its turn even if another one fails; the failures are thrown together at the end.
 */
export async function forEachTenant(job: () => Promise<unknown>): Promise<void> {
  if (!MULTI_TENANT) {
    await job();
    return;
  }
  const failures: string[] = [];
  for (const row of await tenantRepo.findAllActive()) {
    try {
      await runAsTenant(toConnection(row), job);
    } catch (err: any) {
      failures.push(`${row.slug}: ${err.cause?.message ?? err.message}`);
    }
  }
  if (failures.length) throw new Error(failures.join('; '));
}

/** Throws unless a new company can use this slug. */
export async function assertSlugAvailable(slug: string): Promise<void> {
  if (!isValidSlug(slug)) {
    throw new AppError('Slug must be 3-30 lowercase letters, numbers or hyphens, and not a reserved word', 400);
  }
  if (await tenantRepo.findBySlug(slug)) {
    throw new AppError(`A company with the slug "${slug}" already exists`, 409);
  }
}

/** Adds a company whose database already exists. Never creates or changes that database. */
export async function register(input: RegisterTenantInput): Promise<number> {
  await assertSlugAvailable(input.slug);
  return tenantRepo.create({
    slug: input.slug,
    name: input.name,
    url: input.url,
    dbHost: input.host,
    dbPort: input.port,
    dbName: input.database,
    dbUser: input.user,
    dbPassword: encryptTenantSecret(input.password),
    mongoDb: input.mongoDb,
    storageFolder: input.storageFolder,
    employeeCodePrefix: input.employeeCodePrefix,
  });
}
