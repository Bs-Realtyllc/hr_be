import { eq, desc } from 'drizzle-orm';
import { db } from '../config/database';
import { performance360Reviews, employees, designations, departments } from '../../drizzle/schema';
import type { AIDraft, BiasFlag } from '../../drizzle/schema';

const cols = {
  id: performance360Reviews.id,
  employee_id: performance360Reviews.employeeId,
  initiated_by: performance360Reviews.initiatedBy,
  period_start: performance360Reviews.periodStart,
  period_end: performance360Reviews.periodEnd,
  ai_draft: performance360Reviews.aiDraft,
  bias_flags: performance360Reviews.biasFlags,
  final_draft: performance360Reviews.finalDraft,
  status: performance360Reviews.status,
  model_used: performance360Reviews.modelUsed,
  tokens_used: performance360Reviews.tokensUsed,
  created_at: performance360Reviews.createdAt,
  updated_at: performance360Reviews.updatedAt,
};

function insertedId(result: any): number {
  return result[0].insertId as number;
}

export async function create(data: {
  employeeId: number;
  initiatedBy: number;
  periodStart: string;
  periodEnd: string;
  snapshot: Record<string, unknown>;
}): Promise<number> {
  const result = await db.insert(performance360Reviews).values({
    employeeId: data.employeeId,
    initiatedBy: data.initiatedBy,
    periodStart: data.periodStart,
    periodEnd: data.periodEnd,
    snapshot: data.snapshot,
    status: 'pending',
  });
  return insertedId(result);
}

export async function markGenerated(id: number, aiDraft: AIDraft, biasFlags: BiasFlag[], modelUsed: string, tokensUsed?: number) {
  await db.update(performance360Reviews).set({
    aiDraft,
    biasFlags,
    modelUsed,
    tokensUsed: tokensUsed ?? null,
    status: 'generated',
  }).where(eq(performance360Reviews.id, id));
}

export async function updateDraft(id: number, finalDraft: string) {
  await db.update(performance360Reviews).set({
    finalDraft,
    status: 'editing',
  }).where(eq(performance360Reviews.id, id));
}

export async function finalise(id: number, finalDraft: string) {
  await db.update(performance360Reviews).set({
    finalDraft,
    status: 'finalised',
  }).where(eq(performance360Reviews.id, id));
}

export async function findById(id: number | string) {
  const rows = await db
    .select({
      ...cols,
      employee_name: employees.name,
      designation: designations.title,
      department: departments.name,
    })
    .from(performance360Reviews)
    .innerJoin(employees, eq(performance360Reviews.employeeId, employees.id))
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .where(eq(performance360Reviews.id, Number(id)))
    .limit(1);
  return rows[0] ?? null;
}

export async function findByEmployee(employeeId: number | string) {
  return db
    .select(cols)
    .from(performance360Reviews)
    .where(eq(performance360Reviews.employeeId, Number(employeeId)))
    .orderBy(desc(performance360Reviews.createdAt));
}

export async function listAll() {
  return db
    .select({
      ...cols,
      employee_name: employees.name,
      designation: designations.title,
      department: departments.name,
    })
    .from(performance360Reviews)
    .innerJoin(employees, eq(performance360Reviews.employeeId, employees.id))
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .orderBy(desc(performance360Reviews.createdAt));
}
