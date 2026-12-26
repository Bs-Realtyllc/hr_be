import { desc, eq } from 'drizzle-orm';
import { db } from '../config/database';
import { employees, reportRequests } from '../../drizzle/schema';

const columns = {
  id: reportRequests.id,
  title: reportRequests.title,
  description: reportRequests.description,
  status: reportRequests.status,
  requestedById: reportRequests.requestedBy,
  requestedByName: employees.name,
  createdAt: reportRequests.createdAt,
  updatedAt: reportRequests.updatedAt,
};

function toResponse(r: Awaited<ReturnType<typeof baseQuery>>[number]) {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    status: r.status,
    requestedBy: r.requestedById && r.requestedByName ? { id: r.requestedById, name: r.requestedByName } : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function baseQuery() {
  return db
    .select(columns)
    .from(reportRequests)
    .leftJoin(employees, eq(employees.id, reportRequests.requestedBy))
    .$dynamic();
}

/** Newest first. Pass requestedBy to list only one person's requests. */
export async function list(requestedBy?: number) {
  const q = baseQuery();
  if (requestedBy) q.where(eq(reportRequests.requestedBy, requestedBy));
  const rows = await q.orderBy(desc(reportRequests.createdAt), desc(reportRequests.id));
  return rows.map(toResponse);
}

export async function findById(id: number) {
  const rows = await baseQuery().where(eq(reportRequests.id, id)).limit(1);
  return rows[0] ? toResponse(rows[0]) : null;
}

export async function create(requestedBy: number, title: string, description: string): Promise<number> {
  const result = await db.insert(reportRequests).values({ requestedBy, title, description });
  return result[0].insertId;
}

export async function updateStatus(id: number, status: typeof reportRequests.$inferInsert.status, updatedBy: number) {
  const result = await db.update(reportRequests).set({ status, updatedBy }).where(eq(reportRequests.id, id));
  return result[0].affectedRows > 0;
}
