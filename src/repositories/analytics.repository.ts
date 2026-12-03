// Read-only queries behind the Reports hub (/api/analytics/...).
import { and, asc, between, eq, inArray, ne, notInArray, sql } from 'drizzle-orm';
import { db } from '../config/database';
import {
  departments, designations, employeeDailyClock, employeeOffboarding, employees, holidays, leaveBalances,
} from '../../drizzle/schema';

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
  return db
    .select({
      employeeId: employees.id,
      employeeName: employees.name,
      department: departments.name,
      departmentText: employees.department,
      designation: designations.title,
      designationText: employees.designation,
      startDate: employees.startDate,
      leaveType: leaveBalances.leaveType,
      total: leaveBalances.total,
      taken: leaveBalances.taken,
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

export interface RosterFilters {
  employeeIds?: number[];
  departmentId?: number;
}

/**
 * Everyone who has ever been on the roster (terminated included, for history),
 * with their exit date from a completed offboarding if there is one.
 */
export async function findRosterHistory({ employeeIds, departmentId }: RosterFilters) {
  const exitDate = sql<string | null>`(
    SELECT MAX(${employeeOffboarding.lastWorkingDay}) FROM ${employeeOffboarding}
    WHERE ${employeeOffboarding.empId} = ${employees.id} AND ${employeeOffboarding.status} = 'completed'
  )`;
  return db
    .select({
      employeeId: employees.id,
      status: employees.status,
      startDate: employees.startDate,
      exitDate: exitDate,
      department: departments.name,
      departmentText: employees.department,
    })
    .from(employees)
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .where(and(
      employeeIds ? inArray(employees.id, employeeIds) : undefined,
      departmentId ? eq(employees.departmentId, departmentId) : undefined,
    ));
}

/** Rostered employees who clock in (admins don't track attendance), with department and designation. */
export async function findAttendanceRoster({ employeeIds, departmentId }: RosterFilters) {
  return db
    .select({
      employeeId: employees.id,
      employeeName: employees.name,
      startDate: employees.startDate,
      department: departments.name,
      departmentText: employees.department,
      designation: designations.title,
      designationText: employees.designation,
    })
    .from(employees)
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(designations, eq(designations.id, employees.designationId))
    .where(and(
      ON_ROSTER,
      ne(employees.role, 'admin'),
      employeeIds ? inArray(employees.id, employeeIds) : undefined,
      departmentId ? eq(employees.departmentId, departmentId) : undefined,
    ))
    .orderBy(asc(employees.name));
}

export async function findHolidayDates(from: string, to: string): Promise<string[]> {
  const rows = await db
    .select({ date: holidays.holidayDate })
    .from(holidays)
    .where(between(holidays.holidayDate, from, to));
  return rows.map(r => r.date);
}

/** First clock-in per employee per (Nepal) day in the range. */
export async function findFirstClockIns(from: string, to: string, employeeIds: number[]) {
  if (!employeeIds.length) return [];
  return db
    .select({
      employeeId: employeeDailyClock.employeeId,
      clockDate: employeeDailyClock.clockDate,
      firstClockIn: sql<Date>`MIN(${employeeDailyClock.clockIn})`.mapWith(employeeDailyClock.clockIn),
    })
    .from(employeeDailyClock)
    .where(and(
      between(employeeDailyClock.clockDate, from, to),
      inArray(employeeDailyClock.employeeId, employeeIds),
    ))
    .groupBy(employeeDailyClock.employeeId, employeeDailyClock.clockDate);
}
