import { asc, eq, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { employees, signInDomains } from '../../drizzle/schema';

/** Every allowed domain, A–Z, with how many current employees have an email on it. */
export async function findAllWithCounts() {
  const emailDomain = sql<string>`LOWER(SUBSTRING_INDEX(${employees.email}, '@', -1))`;
  const [domains, counts] = await Promise.all([
    db.select({ domain: signInDomains.domain }).from(signInDomains).orderBy(asc(signInDomains.domain)),
    db
      .select({ domain: emailDomain, n: sql<number>`COUNT(*)` })
      .from(employees)
      .where(sql`${employees.status} <> 'terminated'`)
      .groupBy(emailDomain),
  ]);
  const byDomain = new Map(counts.map((c) => [String(c.domain), Number(c.n)]));
  return domains.map((d) => ({ domain: d.domain, employees: byDomain.get(d.domain) ?? 0 }));
}

export async function count(): Promise<number> {
  const [row] = await db.select({ n: sql<number>`COUNT(*)` }).from(signInDomains);
  return Number(row?.n ?? 0);
}

export async function exists(domain: string): Promise<boolean> {
  const [row] = await db.select({ domain: signInDomains.domain }).from(signInDomains).where(eq(signInDomains.domain, domain)).limit(1);
  return !!row;
}

export async function add(domain: string, actorId: number | null) {
  await db.insert(signInDomains).values({ domain, createdBy: actorId });
}

export async function remove(domain: string) {
  await db.delete(signInDomains).where(eq(signInDomains.domain, domain));
}
