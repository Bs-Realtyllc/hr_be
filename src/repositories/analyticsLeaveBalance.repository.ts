// Read-only queries behind the leave reports (/api/analytics/leave-...).
import { and, asc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { departments, designations, employees, leaveBalanceAdjustments, leaveBalances, leaveRequests } from '../../drizzle/schema';

/** Employees who are actually on the roster (not still onboarding, not gone). */
const ON_ROSTER = notInArray(employees.status, ['onboarding', 'terminated']);

export interface LeaveBalanceFilters {
  year: number;
  /** Restrict to these employees (lead scope). Omit for everyone. */
  employeeIds?: number[];
  departmentId?: number;
}

/** One row per employee × balance type; employees with no balance rows come back once with nulls. */
export async function findLeaveBalances({ year, employeeIds, departmentId }: LeaveBalanceFilters) {
  const adjusted = db
    .select({ days: sql`SUM(${leaveBalanceAdjustments.days})` })
    .from(leaveBalanceAdjustments)
    .where(and(
      eq(leaveBalanceAdjustments.employeeId, leaveBalances.employeeId),
      eq(leaveBalanceAdjustments.leaveType, leaveBalances.leaveType),
      eq(leaveBalanceAdjustments.year, leaveBalances.year),
    ));
  return db
    .select({
      employeeId: employees.id,
      employeeName: employees.name,
      department: departments.name,
      departmentText: employees.department,
      designation: designations.title,
      designationText: employees.designation,
      startDate: employees.startDate,
      gender: employees.gender,
      leaveType: leaveBalances.leaveType,
      total: leaveBalances.total,
      taken: leaveBalances.taken,
      carriedOver: leaveBalances.carriedOver,
      adjusted: sql<string>`COALESCE((${adjusted}), 0)`,
    })
    .from(employees)
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(designations, eq(designations.id, employees.designationId))
    .leftJoin(leaveBalances, and(eq(leaveBalances.employeeId, employees.id), eq(leaveBalances.year, year)))
    .where(and(
      ON_ROSTER,
      employeeIds ? inArray(employees.id, employeeIds) : undefined,
      departmentId ? eq(employees.departmentId, departmentId) : undefined,
    ))
    .orderBy(asc(employees.name));
}

/** Approved leave of one type that touches `year`, for the given employees. */
export async function findApprovedLeaves({ year, leaveType, employeeIds }: { year: number; leaveType: string; employeeIds: number[] }) {
  if (!employeeIds.length) return [];
  return db
    .select({
      employeeId: leaveRequests.employeeId,
      startDate: leaveRequests.startDate,
      endDate: leaveRequests.endDate,
      halfDay: leaveRequests.halfDay,
      unpaidDays: leaveRequests.unpaidDays,
    })
    .from(leaveRequests)
    .where(and(
      eq(leaveRequests.status, 'approved'),
      eq(leaveRequests.leaveType, leaveType),
      inArray(leaveRequests.employeeId, employeeIds),
      sql`${leaveRequests.startDate} <= ${`${year}-12-31`}`,
      sql`${leaveRequests.endDate} >= ${`${year}-01-01`}`,
    ));
}

/** Balance adjustments of one type in `year`, summed per employee and month (1–12, by when they were made). */
export async function findAdjustmentsByMonth({ year, leaveType, employeeIds }: { year: number; leaveType: string; employeeIds: number[] }) {
  if (!employeeIds.length) return [];
  const month = sql<number>`MONTH(${leaveBalanceAdjustments.createdAt})`;
  return db
    .select({ employeeId: leaveBalanceAdjustments.employeeId, month, days: sql<number>`SUM(${leaveBalanceAdjustments.days})` })
    .from(leaveBalanceAdjustments)
    .where(and(
      eq(leaveBalanceAdjustments.year, year),
      eq(leaveBalanceAdjustments.leaveType, leaveType),
      inArray(leaveBalanceAdjustments.employeeId, employeeIds),
    ))
    .groupBy(leaveBalanceAdjustments.employeeId, month);
}
