import { eq, desc, and, inArray, sql } from 'drizzle-orm';
import { db } from '../config/database';
import {
  performanceCycles,
  cycleReviews,
  performanceReviews,
  employees,
  departments,
  designations,
} from '../../drizzle/schema';
import { alias } from 'drizzle-orm/mysql-core';

function insertedId(result: any): number {
  return result[0].insertId as number;
}

// ─────────────────────────────────────────────
//  Cycle CRUD
// ─────────────────────────────────────────────

export async function findAll(status?: string) {
  const conditions = status ? [eq(performanceCycles.status, status as any)] : [];
  return db
    .select()
    .from(performanceCycles)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(performanceCycles.createdAt));
}

export async function findById(id: number | string) {
  const rows = await db
    .select()
    .from(performanceCycles)
    .where(eq(performanceCycles.id, Number(id)))
    .limit(1);
  return rows[0] || null;
}

export async function create(data: {
  name: string;
  period_label: string;
  due_date: string;
  created_by: number;
}) {
  const result = await db.insert(performanceCycles).values({
    name: data.name,
    periodLabel: data.period_label,
    dueDate: data.due_date,
    status: 'active',
    createdBy: data.created_by,
  } as any);
  return insertedId(result);
}

export async function update(
  id: number | string,
  data: { name?: string; period_label?: string; due_date?: string; status?: string }
) {
  const patch: Record<string, any> = {};
  if (data.name !== undefined) patch.name = data.name;
  if (data.period_label !== undefined) patch.periodLabel = data.period_label;
  if (data.due_date !== undefined) patch.dueDate = data.due_date;
  if (data.status !== undefined) patch.status = data.status;
  if (!Object.keys(patch).length) return;
  await db.update(performanceCycles).set(patch).where(eq(performanceCycles.id, Number(id)));
}

// ─────────────────────────────────────────────
//  Cycle ↔ Review join
// ─────────────────────────────────────────────

export async function addReview(cycleId: number, reviewId: number) {
  try {
    await db.insert(cycleReviews).values({ cycleId, reviewId });
  } catch (err: any) {
    // Silently skip duplicate entries (review already in cycle)
    if ((err?.code ?? err?.cause?.code) === 'ER_DUP_ENTRY') return;
    throw err;
  }
}

export async function addReviews(cycleId: number, reviewIds: number[]) {
  if (!reviewIds.length) return;
  for (const reviewId of reviewIds) {
    await addReview(cycleId, reviewId);
  }
}

export async function removeReview(cycleId: number, reviewId: number) {
  await db
    .delete(cycleReviews)
    .where(and(eq(cycleReviews.cycleId, cycleId), eq(cycleReviews.reviewId, reviewId)));
}

/** Returns all reviews in a cycle with employee/dept info. */
export async function findCycleReviews(cycleId: number) {
  const reviewer = alias(employees, 'pr_reviewer');
  return db
    .select({
      review_id: performanceReviews.id,
      employee_id: performanceReviews.employeeId,
      employee_name: employees.name,
      designation: designations.title,
      department: departments.name,
      reviewer_id: performanceReviews.reviewerId,
      reviewer_name: reviewer.name,
      review_period: performanceReviews.reviewPeriod,
      overall_rating: performanceReviews.overallRating,
      final_rating: performanceReviews.finalRating,
      status: performanceReviews.status,
      submitted_at: performanceReviews.submittedAt,
      acknowledged_at: performanceReviews.acknowledgedAt,
    })
    .from(cycleReviews)
    .innerJoin(performanceReviews, eq(cycleReviews.reviewId, performanceReviews.id))
    .innerJoin(employees, eq(performanceReviews.employeeId, employees.id))
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .leftJoin(reviewer, eq(performanceReviews.reviewerId, reviewer.id))
    .where(eq(cycleReviews.cycleId, cycleId));
}

/** Summary counts: draft / self_assess / submitted / acknowledged for a cycle */
export async function cycleSummary(cycleId: number) {
  const rows = await db
    .select({ status: performanceReviews.status, cnt: sql<number>`count(*)` })
    .from(cycleReviews)
    .innerJoin(performanceReviews, eq(cycleReviews.reviewId, performanceReviews.id))
    .where(eq(cycleReviews.cycleId, cycleId))
    .groupBy(performanceReviews.status);

  const out: Record<string, number> = {
    draft: 0,
    self_assess_requested: 0,
    self_assessed: 0,
    submitted: 0,
    acknowledged: 0,
    total: 0,
  };
  for (const r of rows) {
    out[r.status as string] = Number(r.cnt);
    out.total += Number(r.cnt);
  }
  return out;
}

/** Returns the cycle_id(s) a given review belongs to. */
export async function findCyclesForReview(reviewId: number) {
  return db
    .select({ cycle_id: cycleReviews.cycleId })
    .from(cycleReviews)
    .where(eq(cycleReviews.reviewId, reviewId));
}
