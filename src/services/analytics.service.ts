import * as analyticsRepo from '../repositories/analytics.repository';
import * as employeeRepo from '../repositories/employee.repository';
import * as leaveRepo from '../repositories/leave.repository';
import * as companySettingsRepo from '../repositories/companySettings.repository';
import * as leaveTypeRepo from '../repositories/leaveType.repository';
import * as workPolicyRepo from '../repositories/workPolicy.repository';
import { buildLateChecker } from './clock.service';
import * as payrollService from './payroll.service';
import * as departmentService from './department.service';
import {
  type AttendanceSummaryQuery, TIMESHEET_MAX_DAYS, type HeadcountQuery, type LeaveBalanceQuery, type SalarySheetQuery,
  type DepartmentBreakdownQuery, type HiresExitsQuery, type SalaryDistributionQuery, type TenureQuery,
  type AppraisalResultsQuery, type GoalStatusQuery, type OvertimeQuery, type TaxSummaryQuery, type LeaveMonthlyQuery,
  type TimesheetQuery, type InternDurationQuery,
} from '../dtos/analytics.dto';
import { computeAttendance, eachDate, isWorkingDay } from '../pkg/attendance';
import { buildHeadcountTrend, monthRange, monthlyMovement } from '../pkg/headcount';
import { ETDS_DUE_DAY, adToBs, etdsDueDate } from '../pkg/nepaliCalendar';
import { leaveTypeApplies } from '../pkg/leaveTypes';
import { availableSoFar, daysByMonth, earnedByMonth, keepsBalance, paidUnpaidByMonth, round1, yearAllotment, type StoredBalance } from '../pkg/leaveBalance';
import type { LeaveTypeRow } from '../repositories/leaveType.repository';
import { overCap, sumOvertime } from '../pkg/overtime';
import { TENURE_BANDS, median, salaryHistogram, tenureBand, yearsBetween } from '../pkg/people';
import { daysBetween, monthBounds, resolveDateRange } from '../pkg/dateRange';
import { nepalDateString } from '../pkg/timezone';
import { salariesInEffect } from '../pkg/compensation';
import { toMonthlySalary } from '../pkg/payrollCalculator';
import { estimateAnnualTax, toAnnualSalary } from '../pkg/taxCalculator';
import { buildPunchDays, taskDetailLine } from '../pkg/punches';
import { dayStatus, effectiveInternshipStatus, internDayCounts } from '../pkg/timesheet';
import { DEFAULT_INTERNSHIP_DAYS } from '../dtos/employee.dto';
import * as trackerService from './tracker.service';
import AppError from '../pkg/AppError';

interface AuthUser {
  id: number;
  role: string;
}

/**
 * Which employees a report may include for this user: admins see everyone
 * (undefined = no restriction), leads see themselves and their direct reports,
 * and anyone else (employee, intern) sees only themselves.
 */
async function scopeFor(user: AuthUser): Promise<number[] | undefined> {
  if (user.role === 'admin') return undefined;
  if (user.role !== 'lead') return [user.id];
  const reportIds = await employeeRepo.findDirectReportIds(user.id);
  return [user.id, ...reportIds];
}

type Balance = { total: number; taken: number; remaining: number; carriedOver: number; adjusted: number; yearTotal: number };

export async function leaveBalance(user: AuthUser, query: LeaveBalanceQuery) {
  const { year, tracked, rows } = await balanceRows(user, query);
  return {
    year,
    leaveTypes: tracked.map((t) => t.key),
    leaveTypeNames: Object.fromEntries(tracked.map((t) => [t.key, t.name])),
    rows: rows.map(({ gender: _gender, startDate: _startDate, ...row }) => row),
  };
}

/** Months of `year` that have happened (all 12 for a past year, none for a future one). */
function monthsSoFar(year: number): number {
  const now = new Date();
  return year < now.getFullYear() ? 12 : year === now.getFullYear() ? now.getMonth() + 1 : 0;
}

/** Every rostered employee in scope with this year's balances (see leaveBalance), keeping gender and start date for callers. */
async function balanceRows(user: AuthUser, query: LeaveBalanceQuery) {
  const now = new Date();
  const thisYear = now.getFullYear();
  const year = query.year ?? thisYear;
  const filters = { year, employeeIds: await scopeFor(user), departmentId: query.departmentId };
  // Only active types that keep a balance (Settings → Leave Policy) are reported.
  const tracked = await leaveTypeRepo.findTracked();

  let rawRows = await analyticsRepo.findLeaveBalances(filters);
  // Balance rows are created lazily. For this year, create the missing ones first
  // so the report shows the right carry-over from last year, then read again.
  if (year === thisYear) {
    const have = new Map<number, Set<string>>();
    for (const r of rawRows) {
      if (!have.has(r.employeeId)) have.set(r.employeeId, new Set());
      if (r.leaveType) have.get(r.employeeId)!.add(r.leaveType);
    }
    const missing = [...have].filter(([, types]) => tracked.some((t) => !types.has(t.key))).map(([id]) => id);
    if (missing.length) {
      for (const id of missing) await employeeRepo.seedLeaveBalances(id, year);
      rawRows = await analyticsRepo.findLeaveBalances(filters);
    }
  }

  // Monthly types count what's been earned so far: through this month for this
  // year, the whole year for past years, nothing yet for future years.
  const month = monthsSoFar(year);

  const byEmployee = new Map<number, {
    employeeId: number;
    employeeName: string;
    department: string | null;
    designation: string | null;
    gender: typeof rawRows[number]['gender'];
    startDate: string | null;
    balances: Record<string, Balance>;
    totalTaken: number;
  }>();

  for (const r of rawRows) {
    // Not employed yet in the requested year — nothing to report.
    if (r.startDate && Number(r.startDate.slice(0, 4)) > year) continue;

    let row = byEmployee.get(r.employeeId);
    if (!row) {
      row = {
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        // Prefer the linked department/designation; fall back to the legacy text column.
        department: r.department ?? r.departmentText ?? null,
        designation: r.designation ?? r.designationText ?? null,
        gender: r.gender,
        startDate: r.startDate ?? null,
        balances: {},
        totalTaken: 0,
      };
      byEmployee.set(r.employeeId, row);
    }
    const type = tracked.find((t) => t.key === r.leaveType);
    if (type) {
      row.balances[type.key] = toBalance(type, { carriedOver: Number(r.carriedOver ?? 0), adjusted: Number(r.adjusted ?? 0), total: Number(r.total ?? 0), taken: Number(r.taken ?? 0) }, year, month, row.startDate);
    }
  }

  for (const row of byEmployee.values()) {
    for (const type of tracked) {
      // No stored row (another year, or not created yet): the type's allotment with nothing taken.
      if (!row.balances[type.key]) {
        row.balances[type.key] = toBalance(type, { carriedOver: 0, adjusted: 0, total: yearAllotment(type, year, row.startDate), taken: 0 }, year, month, row.startDate);
      }
      // A type that doesn't apply (maternity for men, paternity for women) is left
      // out — unless days were actually taken, which is real data to keep showing.
      if (!leaveTypeApplies(type.appliesTo, row.gender) && row.balances[type.key]!.taken === 0) delete row.balances[type.key];
    }
    row.totalTaken = round1(Object.values(row.balances).reduce((s, b) => s + b.taken, 0));
  }

  return { year, tracked, rows: [...byEmployee.values()] };
}

/**
 * Monthly leave sheet for one leave type: days off in each month per employee,
 * unpaid days, and — for a type that keeps a balance — carried over, adjustments,
 * earned so far, taken and left (the same numbers as the Leave Balance report).
 */
export async function leaveMonthly(user: AuthUser, query: LeaveMonthlyQuery) {
  const types = await leaveTypeRepo.findAll({ includeInactive: true });
  const offered = types.filter((t) => t.accrual !== 'none' || t.active);
  const type = query.leaveType
    ? types.find((t) => t.key === query.leaveType)
    : offered.find((t) => keepsBalance(t.accrual)) ?? offered[0];
  if (!type) throw new AppError(query.leaveType ? `Unknown leave type "${query.leaveType}"` : 'No leave types are set up', 400);

  const { year, rows } = await balanceRows(user, { year: query.year, departmentId: query.departmentId });
  const employeeIds = rows.map((r) => r.employeeId);
  const balance = keepsBalance(type.accrual);
  const [leaves, adjustments] = await Promise.all([
    analyticsRepo.findApprovedLeaves({ year, leaveType: type.key, employeeIds }),
    balance ? analyticsRepo.findAdjustmentsByMonth({ year, leaveType: type.key, employeeIds }) : Promise.resolve([]),
  ]);

  const out = rows.flatMap((r) => {
    const mine = leaves.filter((l) => l.employeeId === r.employeeId);
    const months = daysByMonth(mine, year);
    const { paid, unpaid: unpaidMonths } = paidUnpaidByMonth(mine.map((l) => ({ ...l, unpaidDays: Number(l.unpaidDays ?? 0) })), year);
    const daysOff = round1(months.reduce((s, d) => s + d, 0));
    // A type that doesn't apply (maternity for men…) is left out unless days were taken.
    if (!leaveTypeApplies(type.appliesTo, r.gender) && daysOff === 0) return [];
    const b = balance ? r.balances[type.key] : undefined;
    return [{
      employeeId: r.employeeId,
      employeeName: r.employeeName,
      department: r.department,
      designation: r.designation,
      months,
      paidMonths: paid,
      unpaidMonths,
      earnedMonths: b ? earnedByMonth(type, year, r.startDate) : null,
      adjustedMonths: b
        ? Array.from({ length: 12 }, (_, i) =>
            round1(adjustments.filter((a) => a.employeeId === r.employeeId && Number(a.month) === i + 1).reduce((s, a) => s + Number(a.days), 0)),
          )
        : null,
      daysOff,
      unpaid: round1(mine.reduce((s, l) => s + Number(l.unpaidDays ?? 0), 0)),
      carriedOver: b ? b.carriedOver : null,
      adjusted: b ? b.adjusted : null,
      earned: b ? round1(b.total - b.carriedOver - b.adjusted) : null,
      taken: b ? b.taken : null,
      remaining: b ? b.remaining : null,
    }];
  });

  return {
    year,
    leaveType: type.key,
    leaveTypeName: type.name,
    keepsBalance: balance,
    monthsSoFar: monthsSoFar(year),
    leaveTypes: offered.map((t) => ({ key: t.key, name: t.name, keepsBalance: keepsBalance(t.accrual) })),
    rows: out,
  };
}

/** A stored balance as reported: what's available so far (carried + adjustments + earned) and the year's full amount. */
function toBalance(type: LeaveTypeRow, b: StoredBalance, year: number, month: number, startDate: string | null): Balance {
  const total = availableSoFar(type, b, year, month, startDate);
  return {
    total,
    taken: b.taken,
    remaining: round1(total - b.taken),
    carriedOver: b.carriedOver,
    adjusted: b.adjusted,
    yearTotal: round1(b.carriedOver + b.adjusted + b.total),
  };
}

export async function headcount(user: AuthUser, query: HeadcountQuery) {
  const asOf = nepalDateString();
  const roster = await analyticsRepo.findRosterHistory({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  });

  const { trend, gaps } = buildHeadcountTrend(roster, asOf, query.months ?? 12);

  // Today's roster: everyone not still onboarding and not gone.
  const onRoster = roster.filter(r => r.status !== 'onboarding' && r.status !== 'terminated');
  const byDepartment = new Map<string, number>();
  const byStatus: Record<string, number> = {};
  for (const r of onRoster) {
    const dept = r.department ?? r.departmentText ?? 'No department';
    byDepartment.set(dept, (byDepartment.get(dept) ?? 0) + 1);
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
  }

  return {
    asOf: asOf,
    current: {
      total: onRoster.length,
      byDepartment: [...byDepartment.entries()]
        .map(([department, count]) => ({ department, count }))
        .sort((a, b) => b.count - a.count || a.department.localeCompare(b.department)),
      byStatus: byStatus,
    },
    trend,
    dataGaps: gaps,
  };
}

/** Day before a 'YYYY-MM-DD' date. */
function previousDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export async function attendanceSummary(user: AuthUser, query: AttendanceSummaryQuery) {
  const today = nepalDateString();
  const { from, to: requestedTo } = resolveDateRange(query, () => monthBounds(
    query.year ?? Number(today.slice(0, 4)),
    query.month ?? Number(today.slice(5, 7)),
  ));
  // Today isn't over yet, so a range reaching today or later is counted through yesterday.
  const yesterday = previousDay(today);
  const to = requestedTo < yesterday ? requestedTo : yesterday;

  const roster = await analyticsRepo.findAttendanceRoster({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  });
  const ids = roster.map(r => r.employeeId);
  const hasPeriod = from <= to;

  const [holidayDates, clockRows, leaveRows, isLate, settings, workPolicy] = await Promise.all([
    hasPeriod ? analyticsRepo.findHolidayDates(from, to) : Promise.resolve([]),
    hasPeriod ? analyticsRepo.findFirstClockIns(from, to, ids) : Promise.resolve([]),
    hasPeriod ? leaveRepo.findApprovedRangesForAllInRange(from, to) : Promise.resolve([]),
    buildLateChecker(),
    companySettingsRepo.find(),
    workPolicyRepo.find(),
  ]);

  const holidays = new Set(holidayDates);
  const weeklyOffDays = new Set(workPolicy.weeklyOffDays);
  const clocksByEmployee = new Map<number, Map<string, Date>>();
  for (const c of clockRows) {
    if (!c.clockDate) continue;
    if (!clocksByEmployee.has(c.employeeId)) clocksByEmployee.set(c.employeeId, new Map());
    clocksByEmployee.get(c.employeeId)!.set(c.clockDate, c.firstClockIn);
  }
  const leavesByEmployee = new Map<number, Array<{ startDate: string; endDate: string }>>();
  // leaveRepo is an existing snake_case repository.
  for (const l of leaveRows) {
    if (!leavesByEmployee.has(l.employee_id)) leavesByEmployee.set(l.employee_id, []);
    leavesByEmployee.get(l.employee_id)!.push({ startDate: l.start_date, endDate: l.end_date });
  }

  const rows = roster.map(e => {
    const result = hasPeriod
      ? computeAttendance({
          from, to, holidays,
          employee: { startDate: e.startDate },
          clockIns: clocksByEmployee.get(e.employeeId) ?? new Map(),
          leaves: leavesByEmployee.get(e.employeeId) ?? [],
          isLate,
          weeklyOffDays,
        })
      : { workingDays: 0, present: 0, late: 0, leave: 0, absent: 0, attendancePct: null };
    return {
      employeeId: e.employeeId,
      employeeName: e.employeeName,
      department: e.department ?? e.departmentText ?? null,
      designation: e.designation ?? e.designationText ?? null,
      ...result,
      belowThreshold: result.attendancePct !== null && result.attendancePct < workPolicy.attendanceThresholdPct,
    };
  });

  return {
    from,
    to,
    requestedTo,
    thresholdPct: workPolicy.attendanceThresholdPct,
    lateTracking: !!settings?.work_start,
    holidays: hasPeriod ? holidayDates.filter(d => isWorkingDay(d, new Set(), weeklyOffDays)).length : 0,
    weeklyOffDays: workPolicy.weeklyOffDays,
    rows,
  };
}

/** Approved overtime hours per employee for a month, against the monthly cap. */
export async function overtime(user: AuthUser, query: OvertimeQuery) {
  const today = nepalDateString();
  const year = query.year ?? Number(today.slice(0, 4));
  const month = query.month ?? Number(today.slice(5, 7));
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const { overtimeCapHours: capHours } = await workPolicyRepo.find();

  const roster = await analyticsRepo.findAttendanceRoster({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  });
  const requests = await analyticsRepo.findOvertimeRequests(from, to, roster.map(r => r.employeeId));
  const totals = sumOvertime(requests);

  const rows = roster
    .filter(e => totals.has(e.employeeId))
    .map(e => {
      const t = totals.get(e.employeeId)!;
      return {
        employeeId: e.employeeId,
        employeeName: e.employeeName,
        department: e.department ?? e.departmentText ?? null,
        designation: e.designation ?? e.designationText ?? null,
        ...t,
        ...overCap(t.hours, capHours),
      };
    })
    .sort((a, b) => b.hours - a.hours || a.employeeName.localeCompare(b.employeeName));

  return { from, to, capHours, rows };
}

/**
 * Punch days (see buildPunchDays) for these employees in a date range, each with
 * its one-line stand-up task detail.
 */
async function loadPunchDays(from: string, to: string, employeeIds: number[]) {
  const shifts = (await analyticsRepo.findShifts(from, to, employeeIds))
    .filter(s => s.clockIn && s.clockDate)
    .map(s => ({
      clockId: s.clockId,
      employeeId: s.employeeId,
      clockDate: s.clockDate as string,
      clockIn: s.clockIn as Date,
      clockOut: s.clockOut,
      clockOutEstimated: Boolean(s.clockOutEstimated),
      source: s.source,
    }));
  const closedDesktop = shifts.filter(s => s.source === 'desktop' && s.clockOut).map(s => s.clockId);
  const [pauses, verified, standupRows] = await Promise.all([
    analyticsRepo.findPauses(shifts.map(s => s.clockId)),
    trackerService.getVerifiedSecondsByClockIds(closedDesktop),
    analyticsRepo.findStandups(from, to, [...new Set(shifts.map(s => s.employeeId))]),
  ]);
  const taskDetail = new Map(standupRows.map(r => [`${r.employeeId}|${r.date}`, taskDetailLine(r.workedOn, r.completed)]));

  return buildPunchDays(
    shifts,
    pauses
      .filter(p => p.pause)
      .map(p => ({ clockId: p.clockId, pause: p.pause as Date, resume: p.resume, reason: p.reason })),
    verified,
    new Date(),
  ).map(d => ({ ...d, taskDetail: taskDetail.get(`${d.employeeId}|${d.date}`) ?? null }));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Intern Duration (the company's intern sheet): per intern, joining date,
 * internship length (90 unless extended), days completed = calendar days since
 * joining minus leave days (half day = 0.5) minus absent days — the same leave
 * and absent days as the Monthly Timesheet, absences counting only from the
 * first clock-in anyone made (before that the app has no attendance data) —
 * and days remaining. Days stop at
 * the last working day of someone who left; a Completed / Converted internship
 * with no exit date is capped at its length. Admins see everyone; leads see
 * themselves and their direct reports.
 */
export async function internDuration(user: AuthUser, query: InternDurationQuery) {
  const today = nepalDateString();
  const interns = await analyticsRepo.findInterns({ employeeIds: await scopeFor(user), departmentId: query.departmentId });
  const counted = interns.filter(i => i.startDate && i.startDate <= today);
  const ids = counted.map(i => i.employeeId);
  const from = counted.reduce((min, i) => (i.startDate! < min ? i.startDate! : min), today);

  const [clockRows, holidayRows, leaveRows, workPolicy, absenceFrom] = await Promise.all([
    analyticsRepo.findFirstClockIns(from, today, ids),
    analyticsRepo.findHolidays(from, today),
    analyticsRepo.findApprovedLeavesInRange(from, today, ids),
    workPolicyRepo.find(),
    analyticsRepo.findFirstClockDate(),
  ]);
  const holidays = new Map(holidayRows.map(h => [h.date, h.name]));
  const weeklyOffDays = new Set(workPolicy.weeklyOffDays);
  const punchDates = new Map<number, Set<string>>();
  for (const c of clockRows) {
    if (!c.clockDate) continue;
    if (!punchDates.has(c.employeeId)) punchDates.set(c.employeeId, new Set());
    punchDates.get(c.employeeId)!.add(c.clockDate);
  }
  const leavesByEmployee = new Map<number, Array<{ startDate: string; endDate: string; halfDay: boolean; typeName: string }>>();
  for (const l of leaveRows) {
    if (!leavesByEmployee.has(l.employeeId)) leavesByEmployee.set(l.employeeId, []);
    leavesByEmployee.get(l.employeeId)!.push({
      startDate: l.startDate, endDate: l.endDate, halfDay: Boolean(l.halfDay), typeName: l.leaveTypeName ?? l.leaveType,
    });
  }

  const rows = interns.map(i => {
    const internshipDays = i.internshipDays ?? DEFAULT_INTERNSHIP_DAYS;
    const status = effectiveInternshipStatus({ internshipStatus: i.internshipStatus, status: i.status, role: i.role });
    const endDate = i.startDate ? (i.exitDate && i.exitDate < today ? i.exitDate : today) : null;
    const counts = i.startDate && endDate && i.startDate <= endDate
      ? internDayCounts({
          startDate: i.startDate, end: endDate, today, punchDates: punchDates.get(i.employeeId) ?? new Set(),
          holidays, weeklyOffDays, leaves: leavesByEmployee.get(i.employeeId) ?? [], absenceFrom,
        })
      : { calendarDays: 0, leaveDays: 0, absentDays: 0, daysCompleted: 0 };
    // A finished internship with no exit date on file can't run past its length.
    const finished = (status === 'completed' || status === 'converted') && !i.exitDate;
    const daysCompleted = finished ? Math.min(counts.daysCompleted, internshipDays) : counts.daysCompleted;
    return {
      employeeId: i.employeeId,
      employeeName: i.employeeName,
      department: i.department ?? i.departmentText ?? null,
      joiningDate: i.startDate,
      internshipDays,
      calendarDays: counts.calendarDays,
      leaveDays: counts.leaveDays,
      absentDays: counts.absentDays,
      daysCompleted,
      daysRemaining: Math.max(0, internshipDays - daysCompleted),
      endDate,
      status,
    };
  });

  return { asOf: today, absencesFrom: absenceFrom, rows };
}

/**
 * Monthly Timesheet: everything the timesheet Excel template needs for a date
 * range (the whole current month by default) — every rostered employee
 * (listed on each day sheet even with no punch), their punch days, and the
 * range's hours split into regular and overtime. Overtime is approved overtime (as in Overtime & Caps); it is
 * already inside clocked time, so regular = worked − overtime. Admins see
 * everyone; leads see themselves and their direct reports.
 */
export async function timesheet(user: AuthUser, query: TimesheetQuery) {
  const today = nepalDateString();
  const { from, to } = resolveDateRange(query, () => {
    const [year, month] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
    return { from: `${today.slice(0, 7)}-01`, to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) };
  });
  if (daysBetween(from, to) + 1 > TIMESHEET_MAX_DAYS) {
    throw new AppError(`The date range can be at most ${TIMESHEET_MAX_DAYS} days.`, 400);
  }

  const roster = await analyticsRepo.findAttendanceRoster({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  });
  const ids = roster.map(r => r.employeeId);
  const [days, requests, holidayRows, leaveRows, workPolicy, isLate, settings] = await Promise.all([
    loadPunchDays(from, to, ids),
    analyticsRepo.findOvertimeRequests(from, to, ids),
    analyticsRepo.findHolidays(from, to),
    analyticsRepo.findApprovedLeavesInRange(from, to, ids),
    workPolicyRepo.find(),
    buildLateChecker(),
    companySettingsRepo.find(),
  ]);
  const overtimeTotals = sumOvertime(requests);

  // Why someone has no punch on a day: same rules as Attendance Summary (see pkg/timesheet).
  const holidays = new Map(holidayRows.map(h => [h.date, h.name]));
  const weeklyOffDays = new Set(workPolicy.weeklyOffDays);
  const punched = new Set(days.map(d => `${d.employeeId}|${d.date}`));
  const leavesByEmployee = new Map<number, Array<{ startDate: string; endDate: string; halfDay: boolean; typeName: string }>>();
  for (const l of leaveRows) {
    if (!leavesByEmployee.has(l.employeeId)) leavesByEmployee.set(l.employeeId, []);
    leavesByEmployee.get(l.employeeId)!.push({
      startDate: l.startDate, endDate: l.endDate, halfDay: Boolean(l.halfDay), typeName: l.leaveTypeName ?? l.leaveType,
    });
  }
  const statuses = roster.flatMap(e => eachDate(from, to).flatMap(date => {
    const status = dayStatus({
      date, today, hasPunch: punched.has(`${e.employeeId}|${date}`), employeeStartDate: e.startDate,
      holidays, weeklyOffDays, leaves: leavesByEmployee.get(e.employeeId) ?? [],
    });
    return status ? [{ employeeId: e.employeeId, date, ...status }] : [];
  }));

  const workedByEmployee = new Map<number, number>();
  for (const d of days) workedByEmployee.set(d.employeeId, (workedByEmployee.get(d.employeeId) ?? 0) + d.workedMinutes);

  const employees = roster
    .map(e => {
      const totalHours = round2((workedByEmployee.get(e.employeeId) ?? 0) / 60);
      const overtimeHours = round2(overtimeTotals.get(e.employeeId)?.hours ?? 0);
      return {
        employeeId: e.employeeId,
        employeeName: e.employeeName,
        designation: e.designation ?? e.designationText ?? null,
        department: e.department ?? e.departmentText ?? null,
        regularHours: round2(Math.max(0, totalHours - overtimeHours)),
        overtimeHours,
        totalHours,
      };
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

  return {
    from,
    to,
    lateTracking: !!settings?.work_start,
    employees,
    days: days
      .map(d => ({
        employeeId: d.employeeId,
        date: d.date,
        firstIn: d.firstIn,
        lunchOut: d.lunchOut,
        lunchIn: d.lunchIn,
        lastOut: d.lastOut,
        stillClockedIn: d.stillClockedIn,
        clockOutEstimated: d.clockOutEstimated,
        shifts: d.shifts,
        breakMinutes: d.breakMinutes,
        workedMinutes: d.workedMinutes,
        late: isLate(d.firstIn, d.date),
        sources: d.sources,
        taskDetail: d.taskDetail,
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    statuses,
  };
}

/**
 * Payroll figures for one month, for every rostered employee.
 *
 * The single place the Reports hub reads payroll numbers from. It reuses the
 * live calculation behind /payroll/financial-report (that month's overtime and
 * leave adjustments, stored tax), but swaps in the salary that was in effect
 * at the end of that month: payroll's query always uses today's salary, so a
 * raise would otherwise rewrite every past month. When no tax was stored for
 * the month, the tax estimate is redone from that salary too.
 * When the pay-run module lands, this should return a locked run's stored
 * figures when one exists.
 */
export async function getPayrollForMonth(year: number, month: number) {
  const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const [rows, history, identities] = await Promise.all([
    payrollService.buildFinancialReport(null, year, month),
    analyticsRepo.findCompensationHistory(),
    analyticsRepo.findTaxIdentities(year, month),
  ]);
  const salaryAt = salariesInEffect(history, monthEnd);
  const storedTax = new Map(identities.map(i => [i.employeeId, i.profileTaxAmount]));

  return rows.map(r => {
    const id = r.id as number;
    let baseSalary = r.base_salary;
    let tax = r.tax_amount;
    if (salaryAt.has(id)) {
      const comp = salaryAt.get(id);
      const salary = Number(comp?.salary ?? 0);
      const frequency = comp?.payFrequency ?? 'monthly';
      baseSalary = Math.round(toMonthlySalary(salary, frequency));
      if (storedTax.get(id) == null) {
        tax = Math.round(estimateAnnualTax(toAnnualSalary(salary, frequency)) / 12);
      }
    }
    const grossPay = baseSalary + r.overtime_pay;
    const totalDeductions = r.deducted_amount + tax;
    return {
      employeeId: id,
      employeeName: r.name as string,
      designation: (r.designation ?? null) as string | null,
      department: (r.department ?? null) as string | null,
      role: r.role as string,
      /** False when no salary was in effect that month (never entered, or cleared). */
      salarySet: !!salaryAt.get(id),
      baseSalary,
      overtimePay: r.overtime_pay,
      grossPay,
      leaveDeduction: r.deducted_amount,
      tax,
      totalDeductions,
      netPay: grossPay - totalDeductions,
    };
  });
}

/** Payroll rows carry the department name, not its id. */
async function onlyDepartment<T extends { department: string | null }>(rows: T[], departmentId?: number): Promise<T[]> {
  if (!departmentId) return rows;
  const departments = await departmentService.list();
  const name = departments.find(d => d.id === departmentId)?.name;
  return rows.filter(r => r.department === name);
}

/**
 * Per-employee TDS for a month with PAN, for preparing eTDS. Uses the same
 * payroll figures as the Salary Sheet, so the two always agree.
 */
export async function taxSummary(query: TaxSummaryQuery) {
  const today = nepalDateString();
  const year = query.year ?? Number(today.slice(0, 4));
  const month = query.month ?? Number(today.slice(5, 7));

  const [payroll, identities] = await Promise.all([
    getPayrollForMonth(year, month),
    analyticsRepo.findTaxIdentities(year, month),
  ]);
  const byEmployee = new Map(identities.map(i => [i.employeeId, i]));

  const rows = (await onlyDepartment(payroll, query.departmentId)).map(r => {
    const id = byEmployee.get(r.employeeId);
    return {
      employeeId: r.employeeId,
      employeeName: r.employeeName,
      designation: r.designation,
      department: r.department,
      panNo: id?.panNo?.trim() || null,
      monthlyGross: r.grossPay,
      annualisedGross: r.grossPay * 12,
      monthlyTds: r.tax,
      estimatedAnnualTds: r.tax * 12,
      taxSource: (id?.profileTaxAmount != null ? 'profile' : 'estimate') as 'profile' | 'estimate',
    };
  });

  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return {
    year,
    month,
    periodBs: { from: adToBs(`${year}-${mm}-01`), to: adToBs(lastDay) },
    etds: { ...etdsDueDate(year, month), dueDay: ETDS_DUE_DAY },
    rows,
  };
}

export async function salarySheet(query: SalarySheetQuery) {
  const today = nepalDateString();
  const year = query.year ?? Number(today.slice(0, 4));
  const month = query.month ?? Number(today.slice(5, 7));

  let rows = await onlyDepartment(await getPayrollForMonth(year, month), query.departmentId);
  if (query.employmentType) {
    const interns = query.employmentType === 'intern';
    rows = rows.filter(r => (r.role === 'intern') === interns);
  }

  return { year, month, rows };
}

// ── People reports ──

type RosterRow = Awaited<ReturnType<typeof analyticsRepo.findRosterHistory>>[number];

const isOnRoster = (r: RosterRow) => r.status !== 'onboarding' && r.status !== 'terminated';
const deptOf = (r: RosterRow) => r.department ?? r.departmentText ?? null;
const person = (r: RosterRow) => ({
  employeeId: r.employeeId,
  employeeName: r.employeeName,
  department: deptOf(r),
  designation: r.designation ?? r.designationText ?? null,
});

/** First day of the period covering the last `months` months (current month included). */
function periodStart(asOf: string, months: number): string {
  const [y, m] = monthRange(asOf, months)[0];
  return `${y}-${String(m).padStart(2, '0')}-01`;
}

/** Hire/exit dates that fall inside [from, to]. Exits only count once someone is terminated. */
function joinedIn(r: RosterRow, from: string, to: string) {
  return r.status !== 'onboarding' && !!r.startDate && r.startDate >= from && r.startDate <= to;
}
function leftIn(r: RosterRow, from: string, to: string) {
  return r.status === 'terminated' && !!r.exitDate && r.exitDate >= from && r.exitDate <= to;
}

export async function departmentBreakdown(user: AuthUser, query: DepartmentBreakdownQuery) {
  const asOf = nepalDateString();
  const range = resolveDateRange(query, () => ({ from: periodStart(asOf, query.months ?? 12), to: asOf }));
  const from = range.from;
  // Nothing has happened after today yet (and future start dates are still onboarding).
  const to = range.to < asOf ? range.to : asOf;
  const roster = await analyticsRepo.findRosterHistory({ employeeIds: await scopeFor(user) });
  const { gaps } = buildHeadcountTrend(roster, asOf, 1);

  const byDept = new Map<string, { department: string; headcount: number; joined: number; left: number }>();
  const bucket = (r: RosterRow) => {
    const department = deptOf(r) ?? 'No department';
    if (!byDept.has(department)) byDept.set(department, { department, headcount: 0, joined: 0, left: 0 });
    return byDept.get(department)!;
  };
  for (const r of roster) {
    if (isOnRoster(r)) bucket(r).headcount++;
    if (joinedIn(r, from, to)) bucket(r).joined++;
    if (leftIn(r, from, to)) bucket(r).left++;
  }

  return {
    from,
    to,
    asOf,
    rows: [...byDept.values()]
      .map(d => ({ ...d, net: d.joined - d.left }))
      .sort((a, b) => b.headcount - a.headcount || a.department.localeCompare(b.department)),
    dataGaps: gaps,
  };
}

export async function tenure(user: AuthUser, query: TenureQuery) {
  const asOf = nepalDateString();
  const roster = (await analyticsRepo.findRosterHistory({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  })).filter(isOnRoster);

  const rows = roster.map(r => {
    const known = !!r.startDate && r.startDate <= asOf;
    return {
      ...person(r),
      startDate: r.startDate ?? null,
      years: known ? Math.round(yearsBetween(r.startDate!, asOf) * 10) / 10 : null,
      band: tenureBand(r.startDate ?? null, asOf),
    };
  });

  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.band, (counts.get(r.band) ?? 0) + 1);
  const known = rows.filter(r => r.years !== null).map(r => r.years!);

  return {
    asOf,
    bands: [
      ...TENURE_BANDS.map(b => ({ key: b.key as string, label: b.label as string, count: counts.get(b.key) ?? 0 })),
      { key: 'unknown', label: 'No start date', count: counts.get('unknown') ?? 0 },
    ],
    averageYears: known.length ? Math.round((known.reduce((s, y) => s + y, 0) / known.length) * 10) / 10 : null,
    rows,
  };
}

export async function hiresExits(user: AuthUser, query: HiresExitsQuery) {
  const asOf = nepalDateString();
  const range = resolveDateRange(query, () => ({ from: periodStart(asOf, query.months ?? 12), to: asOf }));
  const from = range.from;
  // Nothing has happened after today yet (and future start dates are still onboarding).
  const to = range.to < asOf ? range.to : asOf;
  const roster = await analyticsRepo.findRosterHistory({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  });
  const { gaps } = buildHeadcountTrend(roster, asOf, 1);

  const hires = roster
    .filter(r => joinedIn(r, from, to))
    .map(r => ({ ...person(r), date: r.startDate! }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const exits = roster
    .filter(r => leftIn(r, from, to))
    .map(r => ({ ...person(r), date: r.exitDate!, exitType: r.exitType ?? null }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    from,
    to,
    asOf,
    // A range that ends before it starts (e.g. entirely in the future) has no months to show.
    trend: from <= to ? monthlyMovement(from, to, hires.map(h => h.date), exits.map(e => e.date)) : [],
    hires,
    exits,
    dataGaps: gaps,
  };
}

export async function salaryDistribution(query: SalaryDistributionQuery) {
  const today = nepalDateString();
  let rows = await getPayrollForMonth(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  if (query.departmentId) {
    const name = (await departmentService.list()).find(d => d.id === query.departmentId)?.name;
    rows = rows.filter(r => r.department === name);
  }

  const salaries = rows.map(r => r.baseSalary).filter(s => s > 0);
  const avg = salaries.length ? Math.round(salaries.reduce((s, v) => s + v, 0) / salaries.length) : null;
  return {
    bins: salaryHistogram(salaries),
    stats: {
      count: salaries.length,
      median: median(salaries),
      average: avg,
      min: salaries.length ? Math.min(...salaries) : null,
      max: salaries.length ? Math.max(...salaries) : null,
    },
    missingSalary: rows.length - salaries.length,
  };
}

// ── Performance reports ──

/** category_ratings is JSON; older rows may hold it as a string. */
function parseRatings(v: unknown): Record<string, number> {
  let obj = v;
  if (typeof v === 'string') {
    try { obj = JSON.parse(v); } catch { return {}; }
  }
  if (!obj || typeof obj !== 'object') return {};
  return Object.fromEntries(
    Object.entries(obj as Record<string, unknown>)
      .filter(([, n]) => n !== null && n !== '' && !Number.isNaN(Number(n)))
      .map(([k, n]) => [k, Number(n)]),
  );
}

export async function appraisalResults(user: AuthUser, query: AppraisalResultsQuery) {
  const all = await analyticsRepo.findReviews({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  });
  const periods = [...new Set(all.map(r => r.period))].sort().reverse();

  const rows = all
    .filter(r => query.includeDrafts || r.status !== 'draft')
    .filter(r => !query.period || r.period === query.period)
    .map(r => ({
      reviewId: r.reviewId,
      employeeId: r.employeeId,
      employeeName: r.employeeName,
      department: r.department ?? r.departmentText ?? null,
      designation: r.designation ?? r.designationText ?? null,
      reviewerName: r.reviewerName ?? null,
      period: r.period,
      overallRating: r.overallRating === null ? null : Number(r.overallRating),
      categoryRatings: parseRatings(r.categoryRatings),
      status: r.status ?? 'draft',
      submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
    }));

  const rated = rows.map(r => r.overallRating).filter((n): n is number => n !== null);
  return {
    periods,
    categories: [...new Set(rows.flatMap(r => Object.keys(r.categoryRatings)))],
    averageRating: rated.length ? Math.round((rated.reduce((s, n) => s + n, 0) / rated.length) * 100) / 100 : null,
    rows,
  };
}

/** '2026-03-15' → '2026-H1' (same shape as review periods). */
function halfYear(date: string | null): string {
  if (!date) return 'No due date';
  return `${date.slice(0, 4)}-H${Number(date.slice(5, 7)) <= 6 ? 1 : 2}`;
}

export async function goalStatus(user: AuthUser, query: GoalStatusQuery) {
  const rows = (await analyticsRepo.findGoals({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  })).filter(g => !query.category || g.category === query.category);

  const byPeriod = new Map<string, { period: string; total: number; achieved: number; inProgress: number; atRisk: number; missed: number }>();
  for (const g of rows) {
    const period = halfYear(g.dueDate);
    if (!byPeriod.has(period)) byPeriod.set(period, { period, total: 0, achieved: 0, inProgress: 0, atRisk: 0, missed: 0 });
    const p = byPeriod.get(period)!;
    p.total++;
    if (g.status === 'completed') p.achieved++;
    else if (g.status === 'missed') p.missed++;
    else {
      p.inProgress++;
      if (g.status === 'at_risk') p.atRisk++;
    }
  }

  return {
    periods: [...byPeriod.values()]
      // Oldest period first; 'No due date' last.
      .sort((a, b) => (a.period === 'No due date' ? 1 : b.period === 'No due date' ? -1 : a.period.localeCompare(b.period)))
      .map(p => ({ ...p, achievedPct: p.total ? Math.round((p.achieved / p.total) * 1000) / 10 : null })),
  };
}
