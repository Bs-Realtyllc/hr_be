import { and, eq, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { leaveBalances, leavePolicies } from '../../drizzle/schema';
import { BALANCE_LEAVE_TYPES, type BalanceLeaveType } from '../pkg/leaveTypes';

export type LeaveAllotment = Record<BalanceLeaveType, number>;

/**
 * Used only if a leave_policies row is missing (migration 0037 seeds all four).
 * These were the hardcoded values before the policy became editable.
 */
const FALLBACK_ALLOTMENT: LeaveAllotment = {
  sick: 12,
  bereavement: 3,
  maternity: 60,
  paternity: 30,
};

/** Days per leave type every employee gets each year. */
export async function getAllotment(): Promise<LeaveAllotment> {
  const rows = await db
    .select({ leaveType: leavePolicies.leaveType, daysPerYear: leavePolicies.daysPerYear })
    .from(leavePolicies);
  const allotment = { ...FALLBACK_ALLOTMENT };
  for (const r of rows) allotment[r.leaveType] = r.daysPerYear;
  return allotment;
}

/** The policy as stored, one entry per leave type in BALANCE_LEAVE_TYPES order. */
export async function findAll() {
  const rows = await db
    .select({ leaveType: leavePolicies.leaveType, daysPerYear: leavePolicies.daysPerYear, updatedAt: leavePolicies.updatedAt })
    .from(leavePolicies);
  const byType = new Map(rows.map((r) => [r.leaveType, r]));
  return BALANCE_LEAVE_TYPES.map((type) => ({
    leave_type: type,
    days_per_year: byType.get(type)?.daysPerYear ?? FALLBACK_ALLOTMENT[type],
    updated_at: byType.get(type)?.updatedAt ?? null,
  }));
}

/**
 * Saves the policy and applies it to `year`'s existing balances in one transaction:
 * each employee's total becomes the new number; days already taken are left as they are.
 * Balances are never edited per employee, so no individual adjustment is overwritten.
 */
export async function save(allotment: LeaveAllotment, year: number, actorId: number | null) {
  await db.transaction(async (tx) => {
    for (const type of BALANCE_LEAVE_TYPES) {
      const days = allotment[type];
      await tx
        .insert(leavePolicies)
        .values({ leaveType: type, daysPerYear: days, updatedBy: actorId })
        .onDuplicateKeyUpdate({ set: { daysPerYear: days, updatedBy: actorId, updatedAt: sql`CURRENT_TIMESTAMP` } });
      await tx
        .update(leaveBalances)
        .set({ total: days })
        .where(and(eq(leaveBalances.leaveType, type), eq(leaveBalances.year, year)));
    }
  });
}
