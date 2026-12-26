import { eq } from 'drizzle-orm';
import { masterDb } from '../config/masterDb';
import { tenants, type NewTenant, type Tenant } from '../../drizzle/master/schema';

export async function findBySlug(slug: string): Promise<Tenant | null> {
  const rows = await masterDb.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  return rows[0] ?? null;
}

export async function findAllActive(): Promise<Tenant[]> {
  return masterDb.select().from(tenants).where(eq(tenants.isActive, true)).orderBy(tenants.id);
}

/** The company that was here before MULTI_TENANT; see storageFolder in the schema. */
export async function findOriginal(): Promise<Tenant | null> {
  const rows = await masterDb.select().from(tenants).where(eq(tenants.storageFolder, '')).limit(1);
  return rows[0] ?? null;
}

export async function create(data: NewTenant): Promise<number> {
  const [result] = await masterDb.insert(tenants).values(data);
  return result.insertId;
}
