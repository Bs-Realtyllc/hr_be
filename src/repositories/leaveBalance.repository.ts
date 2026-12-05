import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { employees, leaveBalanceAdjustments, leaveBalances } from '../../drizzle/schema';

export interface AdjustmentInput {
  employeeId: number;
  leaveType: string;
  year: number;
  days: number;
  reason: string;
}

/**
 * Records adjustments and adds each to its balance row's `adjusted`, all or
 * nothing. The balance rows must already exist (seed them first).
 */
export async function addAdjustments(items: AdjustmentInput[], actorId: number | null) {
  if (!items.length) return;
  await db.transaction(async (tx) => {
    for (const a of items) {
      await tx.insert(leaveBalanceAdjustments).values({ ...a, createdBy: actorId });
      await tx
        .update(leaveBalances)
        .set({ adjusted: sql`${leaveBalances.adjusted} + ${a.days}` })
        .where(and(eq(leaveBalances.employeeId, a.employeeId), eq(leaveBalances.leaveType, a.leaveType), eq(leaveBalances.year, a.year)));
    }
  });
}

/** An employee's adjustments for a year, newest first, with who made each. */
export async function findAdjustments(employeeId: number, year: number) {
  return db
    .select({
      id: leaveBalanceAdjustments.id,
      leaveType: leaveBalanceAdjustments.leaveType,
      days: leaveBalanceAdjustments.days,
      reason: leaveBalanceAdjustments.reason,
      createdAt: leaveBalanceAdjustments.createdAt,
      createdByName: employees.name,
    })
    .from(leaveBalanceAdjustments)
    .leftJoin(employees, eq(employees.id, leaveBalanceAdjustments.createdBy))
    .where(and(eq(leaveBalanceAdjustments.employeeId, employeeId), eq(leaveBalanceAdjustments.year, year)))
    .orderBy(desc(leaveBalanceAdjustments.createdAt), desc(leaveBalanceAdjustments.id));
}
