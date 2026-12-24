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

export async function count(): Promise<number> {
  return masterDb.$count(tenants);
}

export async function create(data: NewTenant): Promise<number> {
  const [result] = await masterDb.insert(tenants).values(data);
  return result.insertId;
}
