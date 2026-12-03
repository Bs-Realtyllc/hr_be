import { and, eq } from 'drizzle-orm';
import { db } from '../config/database';
import { userPreferences } from '../../drizzle/schema';

export async function find(employeeId: number, prefKey: string): Promise<unknown | null> {
  const rows = await db
    .select({ value: userPreferences.value })
    .from(userPreferences)
    .where(and(eq(userPreferences.employeeId, employeeId), eq(userPreferences.prefKey, prefKey)))
    .limit(1);
  return rows[0]?.value ?? null;
}

export async function upsert(employeeId: number, prefKey: string, value: unknown): Promise<void> {
  await db
    .insert(userPreferences)
    .values({ employeeId, prefKey, value })
    .onDuplicateKeyUpdate({ set: { value, updatedAt: new Date() } });
}
