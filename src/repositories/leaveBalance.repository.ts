import { and, eq, sql } from 'drizzle-orm';
import { db, pool } from '../config/database';
import { leaveBalances, leaveBalanceAdjustments, employees } from '../../drizzle/schema';
import type { AdjustmentInput, ImportInput } from '../dtos/leaveBalance.dto';

export async function findAdjustments(employeeId: number) {
  const rows: any = await db.execute(sql`
    SELECT a.id, a.leave_type, a.days, a.reason, a.created_at,
           e.name AS created_by
    FROM leave_balance_adjustments a
    LEFT JOIN employees e ON e.id = a.created_by
    WHERE a.employee_id = ${employeeId}
    ORDER BY a.created_at DESC
  `);
  return rows[0] as any[];
}

export async function addAdjustment(data: AdjustmentInput, actorId: number | null) {
  await db.insert(leaveBalanceAdjustments).values({
    employeeId: data.employee_id,
    leaveType: data.leave_type,
    days: String(data.days),
    reason: data.reason,
    createdBy: actorId,
  } as any);
}

export async function getRemainingAfterAdjustment(employeeId: number, leaveType: string, year: number): Promise<number> {
  const rows: any = await db.execute(sql`
    SELECT
      COALESCE(lb.total, 0) - COALESCE(lb.taken, 0) + COALESCE(adj.total_adj, 0) AS remaining
    FROM (SELECT 1) dummy
    LEFT JOIN leave_balances lb
      ON lb.employee_id = ${employeeId} AND lb.leave_type = ${leaveType} AND lb.year = ${year}
    LEFT JOIN (
      SELECT SUM(days) AS total_adj
      FROM leave_balance_adjustments
      WHERE employee_id = ${employeeId} AND leave_type = ${leaveType}
    ) adj ON 1=1
  `);
  return Number((rows[0] as any)[0]?.remaining ?? 0);
}

export async function bulkImport(rows: ImportInput['rows'], year: number) {
  let updated = 0;
  let unchanged = 0;

  for (const row of rows) {
    // Get current taken so we can back-calculate total = remaining + taken
    const existing = await db.select({
      taken: leaveBalances.taken,
      total: leaveBalances.total,
    }).from(leaveBalances)
      .where(and(
        eq(leaveBalances.employeeId, row.employee_id),
        eq(leaveBalances.leaveType, row.leave_type),
        eq(leaveBalances.year, year),
      )).limit(1);

    const taken = Number(existing[0]?.taken ?? 0);
    const newTotal = row.remaining + taken;
    const currentTotal = Number(existing[0]?.total ?? 0);

    if (existing.length === 0) {
      await db.insert(leaveBalances).values({
        employeeId: row.employee_id,
        leaveType: row.leave_type,
        total: String(newTotal),
        taken: '0',
        year,
      } as any);
      updated++;
    } else if (Math.round((newTotal - currentTotal) * 10) !== 0) {
      await db.update(leaveBalances)
        .set({ total: String(newTotal) } as any)
        .where(and(
          eq(leaveBalances.employeeId, row.employee_id),
          eq(leaveBalances.leaveType, row.leave_type),
          eq(leaveBalances.year, year),
        ));
      updated++;
    } else {
      unchanged++;
    }
  }

  return { updated, unchanged };
}
