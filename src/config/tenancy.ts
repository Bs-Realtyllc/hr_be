/**
 * Off (the default): one company, in the database named by the DB_* variables.
 * On (MULTI_TENANT=true): every request, socket and job uses the database of its own
 * company, looked up in the master database. There is no default company to fall back to.
 */
export const MULTI_TENANT = process.env.MULTI_TENANT === 'true';
