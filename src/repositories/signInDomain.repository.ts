import { eq, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { signInDomains, employees } from '../../drizzle/schema';

export async function findAll() {
  const rows: any = await db.execute(sql`
    SELECT d.domain,
           COUNT(CASE WHEN e.status NOT IN ('terminated','onboarding') AND e.email LIKE CONCAT('%@', d.domain) THEN 1 END) AS employees
    FROM sign_in_domains d
    LEFT JOIN employees e ON e.email LIKE CONCAT('%@', d.domain)
    GROUP BY d.domain
    ORDER BY d.domain
  `);
  return rows[0] as any[];
}

export async function exists(domain: string): Promise<boolean> {
  const rows = await db.select({ domain: signInDomains.domain }).from(signInDomains)
    .where(eq(signInDomains.domain, domain)).limit(1);
  return rows.length > 0;
}

export async function add(domain: string, actorId: number | null) {
  await db.insert(signInDomains).values({ domain, createdBy: actorId } as any);
}

export async function remove(domain: string) {
  await db.delete(signInDomains).where(eq(signInDomains.domain, domain));
}
