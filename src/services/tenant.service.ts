import AppError from '../pkg/AppError';
import { decryptTenantSecret, encryptTenantSecret } from '../pkg/tenantSecret';
import * as tenantRepo from '../repositories/tenant.repository';

/** One company and how to reach its own database. */
export interface TenantConnection {
  id: number;
  slug: string;
  name: string;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

export interface RegisterTenantInput {
  slug: string;
  name: string;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

// How long a deactivated company or changed password can keep being served.
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { tenant: TenantConnection; expiresAt: number }>();

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{1,28})[a-z0-9]$/;
const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'assets', 'cdn', 'dev', 'ftp', 'hr', 'mail', 'master', 'root', 'smtp',
  'staging', 'static', 'status', 'support', 'test', 'www',
]);

export const isValidSlug = (slug: string) => SLUG_RE.test(slug) && !RESERVED_SLUGS.has(slug);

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

  const tenant: TenantConnection = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    host: row.dbHost,
    port: row.dbPort,
    database: row.dbName,
    user: row.dbUser,
    password: decryptTenantSecret(row.dbPassword),
  };
  cache.set(slug, { tenant, expiresAt: Date.now() + CACHE_TTL_MS });
  return tenant;
}

/** Adds a company whose database already exists. Never creates or changes that database. */
export async function register(input: RegisterTenantInput): Promise<number> {
  if (!isValidSlug(input.slug)) {
    throw new AppError('Slug must be 3-30 lowercase letters, numbers or hyphens, and not a reserved word', 400);
  }
  if (await tenantRepo.findBySlug(input.slug)) {
    throw new AppError(`A company with the slug "${input.slug}" already exists`, 409);
  }
  return tenantRepo.create({
    slug: input.slug,
    name: input.name,
    dbHost: input.host,
    dbPort: input.port,
    dbName: input.database,
    dbUser: input.user,
    dbPassword: encryptTenantSecret(input.password),
  });
}
