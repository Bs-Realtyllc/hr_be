// Read-only queries behind the daily attendance log and overtime totals.
import { and, between, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { employeeDailyClock, holidays, leaveRequests, leaveTypes, overtimeRequests } from '../../drizzle/schema';

/** The first day anyone clocked in: when attendance tracking in the app started. Null if nobody has. */
export async function findFirstClockDate(): Promise<string | null> {
  const [row] = await db
    .select({ first: sql<string | null>`MIN(${employeeDailyClock.clockDate})` })
    .from(employeeDailyClock);
  return row?.first ?? null;
}

/** Public holidays in the range with their names. */
export async function findHolidays(from: string, to: string) {
  return db
    .select({ date: holidays.holidayDate, name: holidays.name })
    .from(holidays)
    .where(between(holidays.holidayDate, from, to));
}

/** Approved leave overlapping the range, with the type's name (the stored key when the type was removed). */
export async function findApprovedLeavesInRange(from: string, to: string, employeeIds: number[]) {
  if (!employeeIds.length) return [];
  return db
    .select({
      employeeId: leaveRequests.employeeId,
      startDate: leaveRequests.startDate,
      endDate: leaveRequests.endDate,
      halfDay: leaveRequests.halfDay,
      leaveType: leaveRequests.leaveType,
      leaveTypeName: leaveTypes.name,
    })
    .from(leaveRequests)
    .leftJoin(leaveTypes, eq(leaveTypes.key, leaveRequests.leaveType))
    .where(and(
      eq(leaveRequests.status, 'approved'),
      inArray(leaveRequests.employeeId, employeeIds),
      sql`${leaveRequests.startDate} <= ${to}`,
      sql`${leaveRequests.endDate} >= ${from}`,
    ));
}

/** Overtime requests (any status) with a work date in [from, to] for these employees. */
export async function findOvertimeRequests(from: string, to: string, employeeIds: number[]) {
  if (!employeeIds.length) return [];
  return db
    .select({
      employeeId: overtimeRequests.employeeId,
      workDate: overtimeRequests.workDate,
      requestType: overtimeRequests.requestType,
      status: overtimeRequests.status,
      hours: overtimeRequests.hours,
      actualHours: overtimeRequests.actualHours,
    })
    .from(overtimeRequests)
    .where(and(
      between(overtimeRequests.workDate, from, to),
      inArray(overtimeRequests.employeeId, employeeIds),
    ));
}
