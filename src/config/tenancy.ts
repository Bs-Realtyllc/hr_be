/**
 * Off (the default): one company, in the database named by the DB_* variables.
 * On (MULTI_TENANT=true): every request, socket and job uses the database of its own
 * company, looked up in the master database. There is no default company to fall back to.
 */
export const MULTI_TENANT = process.env.MULTI_TENANT === 'true';

/** TENANT_URL_PATTERN without a trailing slash. With {slug} in it, every company has its own address. */
export const TENANT_URL_PATTERN = process.env.TENANT_URL_PATTERN?.replace(/\/+$/, '') || undefined;

/**
 * The one address all companies use, or undefined when each has its own. The company then
 * comes from who is logged in instead of from the address; see middleware/tenant.ts.
 */
export const SHARED_SITE_URL =
  MULTI_TENANT && TENANT_URL_PATTERN && !TENANT_URL_PATTERN.includes('{slug}') ? TENANT_URL_PATTERN : undefined;
