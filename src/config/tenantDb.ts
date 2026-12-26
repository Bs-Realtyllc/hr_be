import mysql, { type Pool } from 'mysql2/promise';
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import { getContext } from '../pkg/requestContext';
import { mysqlTls } from './mysqlTls';
import { MULTI_TENANT } from './tenancy';

/** One company and how to reach its own database. */
export interface TenantConnection {
  id: number;
  slug: string;
  name: string;
  /** Address of its site, e.g. https://acme.example.com */
  url: string;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  mongoDb: string;
  /** Empty for the original company; see drizzle/master/schema.ts. */
  storageFolder: string;
  employeeCodePrefix: string;
}

interface TenantDb {
  tenant: TenantConnection;
  pool: Pool;
  db: MySql2Database;
}

const open = new Map<number, TenantDb>();

const sameServer = (a: TenantConnection, b: TenantConnection) =>
  a.host === b.host && a.port === b.port && a.database === b.database && a.user === b.user && a.password === b.password;

function connect(tenant: TenantConnection): TenantDb {
  const existing = open.get(tenant.id);
  if (existing && sameServer(existing.tenant, tenant)) return existing;

  // Idle connections close by themselves, so a quiet company costs nothing and its pool never
  // has to be shut down, which could cut off a query that is still running.
  const pool = mysql.createPool({
    host: tenant.host,
    port: tenant.port,
    user: tenant.user,
    password: tenant.password,
    database: tenant.database,
    ssl: mysqlTls(tenant.host),
    waitForConnections: true,
    connectionLimit: 10,
    maxIdle: 0,
    idleTimeout: 60_000,
    timezone: '+00:00',
  });
  const entry = { tenant, pool, db: drizzle(pool, { mode: 'default' }) };
  open.set(tenant.id, entry);
  return entry;
}

/** The company of the current request, socket event or job. Throws rather than guess one. */
export function currentTenant(): TenantConnection {
  const tenant = getContext()?.tenant;
  if (!tenant) throw new Error('No company selected: this code ran outside a request or runAsTenant()');
  return tenant;
}

/**
 * Whether this is the company that was here before MULTI_TENANT. The Discord bot, n8n and the
 * job portal are set up in .env for that company only, so no other one may use them.
 */
export const isOriginalCompany = () => !MULTI_TENANT || currentTenant().storageFolder === '';

/** Stands in for a database object, passing each use on to the current company's own one. */
export function perTenant<K extends 'db' | 'pool'>(key: K): TenantDb[K] {
  return new Proxy({} as TenantDb[K], {
    get(_target, prop) {
      const real = connect(currentTenant())[key] as any;
      const value = real[prop];
      return typeof value === 'function' ? value.bind(real) : value;
    },
  });
}

/** Closes every company's connections. For scripts that need to exit. */
export async function closeTenantDbs() {
  await Promise.all([...open.values()].map(({ pool }) => pool.end()));
  open.clear();
}
