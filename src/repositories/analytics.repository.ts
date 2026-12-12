// Read-only queries behind the Reports hub (/api/analytics/...).
import { and, asc, between, eq, inArray, isNotNull, ne, notInArray, or, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { alias } from 'drizzle-orm/mysql-core';
import {
  departments, designations, employeeClockPauses, employeeCompensationHistory, employeeDailyClock, employeeOffboarding, employees, goals, holidays, leaveBalances,
  employeeTaxProfiles, overtimeRequests, performanceReviews, leaveRequests, leaveBalanceAdjustments, standups, leaveTypes,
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
      gender: employees.gender,
      leaveType: leaveBalances.leaveType,
      total: leaveBalances.total,
      taken: leaveBalances.taken,
      carriedOver: leaveBalances.carriedOver,
      adjusted: leaveBalances.adjusted,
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
  // Exit type of that same (latest) completed offboarding.
  const exitType = sql<string | null>`(
    SELECT ${employeeOffboarding.exitType} FROM ${employeeOffboarding}
    WHERE ${employeeOffboarding.empId} = ${employees.id} AND ${employeeOffboarding.status} = 'completed'
    ORDER BY ${employeeOffboarding.lastWorkingDay} DESC LIMIT 1
  )`;
  return db
    .select({
      employeeId: employees.id,
      employeeName: employees.name,
      status: employees.status,
      startDate: employees.startDate,
      exitDate: exitDate,
      exitType: exitType,
      department: departments.name,
      departmentText: employees.department,
      designation: designations.title,
      designationText: employees.designation,
    })
    .from(employees)
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(designations, eq(designations.id, employees.designationId))
    .where(and(
      employeeIds ? inArray(employees.id, employeeIds) : undefined,
      departmentId ? eq(employees.departmentId, departmentId) : undefined,
    ));
}

/** The first day anyone clocked in: when attendance tracking in the app started. Null if nobody has. */
export async function findFirstClockDate(): Promise<string | null> {
  const [row] = await db
    .select({ first: sql<string | null>`MIN(${employeeDailyClock.clockDate})` })
    .from(employeeDailyClock);
  return row?.first ?? null;
}

/**
 * Interns for the Intern Duration report: current interns, plus anyone with
 * internship details (finished, converted or terminated interns). Terminated
 * people are included; still-onboarding ones aren't. exitDate is the last
 * working day of their latest completed offboarding, if any.
 */
export async function findInterns({ employeeIds, departmentId }: RosterFilters) {
  const exitDate = sql<string | null>`(
    SELECT MAX(${employeeOffboarding.lastWorkingDay}) FROM ${employeeOffboarding}
    WHERE ${employeeOffboarding.empId} = ${employees.id} AND ${employeeOffboarding.status} = 'completed'
  )`;
  return db
    .select({
      employeeId: employees.id,
      employeeName: employees.name,
      role: employees.role,
      status: employees.status,
      startDate: employees.startDate,
      internshipDays: employees.internshipDays,
      internshipStatus: employees.internshipStatus,
      exitDate: exitDate,
      department: departments.name,
      departmentText: employees.department,
    })
    .from(employees)
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .where(and(
      or(eq(employees.role, 'intern'), isNotNull(employees.internshipStatus)),
      ne(employees.status, 'onboarding'),
      employeeIds ? inArray(employees.id, employeeIds) : undefined,
      departmentId ? eq(employees.departmentId, departmentId) : undefined,
    ))
    .orderBy(asc(employees.name));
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

/** Public holidays in the range with their names (Monthly Timesheet). */
export async function findHolidays(from: string, to: string) {
  return db
    .select({ date: holidays.holidayDate, name: holidays.name })
    .from(holidays)
    .where(between(holidays.holidayDate, from, to));
}

/**
 * Approved leave overlapping the range for these employees, with the leave
 * type's name (falls back to the stored key when the type was removed).
 */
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

/** Every clock shift on [from, to] for these employees, oldest first (Daily Punches). */
export async function findShifts(from: string, to: string, employeeIds: number[]) {
  if (!employeeIds.length) return [];
  return db
    .select({
      clockId: employeeDailyClock.id,
      employeeId: employeeDailyClock.employeeId,
      clockDate: employeeDailyClock.clockDate,
      clockIn: employeeDailyClock.clockIn,
      clockOut: employeeDailyClock.clockOut,
      clockOutEstimated: employeeDailyClock.clockOutEstimated,
      source: employeeDailyClock.source,
    })
    .from(employeeDailyClock)
    .where(and(
      between(employeeDailyClock.clockDate, from, to),
      inArray(employeeDailyClock.employeeId, employeeIds),
    ))
    .orderBy(asc(employeeDailyClock.clockIn));
}

/** Pauses inside these shifts. */
export async function findPauses(clockIds: number[]) {
  if (!clockIds.length) return [];
  return db
    .select({
      clockId: employeeClockPauses.clockId, pause: employeeClockPauses.pause, resume: employeeClockPauses.resume,
      reason: employeeClockPauses.reason,
    })
    .from(employeeClockPauses)
    .where(inArray(employeeClockPauses.clockId, clockIds));
}

/** Stand-up text per employee per day in a date range (Daily Punches' task detail). */
export async function findStandups(from: string, to: string, employeeIds: number[]) {
  if (!employeeIds.length) return [];
  return db
    .select({
      employeeId: standups.employeeId, date: standups.standupDate,
      workedOn: standups.workedOn, completed: standups.completed,
    })
    .from(standups)
    .where(and(inArray(standups.employeeId, employeeIds), between(standups.standupDate, from, to)));
}

const reviewer = alias(employees, 'reviewer');

/** Performance reviews with the employee's department/designation and the reviewer's name. */
export async function findReviews({ employeeIds, departmentId }: RosterFilters) {
  return db
    .select({
      reviewId: performanceReviews.id,
      employeeId: employees.id,
      employeeName: employees.name,
      department: departments.name,
      departmentText: employees.department,
      designation: designations.title,
      designationText: employees.designation,
      reviewerName: reviewer.name,
      period: performanceReviews.reviewPeriod,
      overallRating: performanceReviews.overallRating,
      categoryRatings: performanceReviews.categoryRatings,
      status: performanceReviews.status,
      submittedAt: performanceReviews.submittedAt,
    })
    .from(performanceReviews)
    .innerJoin(employees, eq(employees.id, performanceReviews.employeeId))
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(designations, eq(designations.id, employees.designationId))
    .leftJoin(reviewer, eq(reviewer.id, performanceReviews.reviewerId))
    .where(and(
      employeeIds ? inArray(employees.id, employeeIds) : undefined,
      departmentId ? eq(employees.departmentId, departmentId) : undefined,
    ))
    .orderBy(asc(employees.name));
}

export async function findGoals({ employeeIds, departmentId }: RosterFilters) {
  return db
    .select({
      goalId: goals.id,
      employeeId: goals.employeeId,
      category: goals.category,
      status: goals.status,
      dueDate: goals.dueDate,
    })
    .from(goals)
    .innerJoin(employees, eq(employees.id, goals.employeeId))
    .where(and(
      employeeIds ? inArray(goals.employeeId, employeeIds) : undefined,
      departmentId ? eq(employees.departmentId, departmentId) : undefined,
    ));
}

/** Overtime requests (any status) with a work date in [from, to] for these employees. */
export async function findOvertimeRequests(from: string, to: string, employeeIds: number[]) {
  if (!employeeIds.length) return [];
  return db
    .select({
      employeeId: overtimeRequests.employeeId,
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

/**
 * PAN per rostered employee, and whether the month has a stored TDS amount
 * on their tax profile (the same lookup payroll uses; without one, payroll
 * falls back to the bracket estimate).
 */
/** Every salary row ever recorded, oldest first; the service picks the one in effect. */
export async function findCompensationHistory() {
  return db
    .select({
      employeeId: employeeCompensationHistory.employeeId,
      salary: employeeCompensationHistory.salary,
      payFrequency: employeeCompensationHistory.payFrequency,
      effectiveFrom: employeeCompensationHistory.effectiveFrom,
      effectiveTo: employeeCompensationHistory.effectiveTo,
    })
    .from(employeeCompensationHistory)
    .orderBy(asc(employeeCompensationHistory.employeeId), asc(employeeCompensationHistory.effectiveFrom));
}

export async function findTaxIdentities(year: number, month: number) {
  return db
    .select({
      employeeId: employees.id,
      panNo: employees.panNo,
      profileTaxAmount: employeeTaxProfiles.taxAmount,
    })
    .from(employees)
    .leftJoin(employeeTaxProfiles, and(
      eq(employeeTaxProfiles.panNo, employees.panNo),
      eq(employeeTaxProfiles.month, month),
      eq(employeeTaxProfiles.year, year),
    ))
    .where(ON_ROSTER);
}
