import * as analyticsRepo from '../repositories/analytics.repository';
import * as employeeRepo from '../repositories/employee.repository';
import * as leaveRepo from '../repositories/leave.repository';
import * as companySettingsRepo from '../repositories/companySettings.repository';
import { buildLateChecker } from './clock.service';
import * as payrollService from './payroll.service';
import * as departmentService from './department.service';
import {
  ATTENDANCE_THRESHOLD_PCT, BALANCE_LEAVE_TYPES,
  type AttendanceSummaryQuery, type HeadcountQuery, type LeaveBalanceQuery, type SalarySheetQuery,
} from '../dtos/analytics.dto';
import { computeAttendance, eachDate, isWorkingDay } from '../pkg/attendance';
import { buildHeadcountTrend } from '../pkg/headcount';
import { nepalDateString } from '../pkg/timezone';

interface AuthUser {
  id: number;
  role: string;
}

/**
 * Which employees a report may include for this user: admins see everyone
 * (undefined = no restriction), leads see themselves and their direct reports.
 * Routes already reject other roles via requireRole.
 */
async function scopeFor(user: AuthUser): Promise<number[] | undefined> {
  if (user.role === 'admin') return undefined;
  const reportIds = await employeeRepo.findDirectReportIds(user.id);
  return [user.id, ...reportIds];
}

type Balance = { total: number; taken: number; remaining: number };

export async function leaveBalance(user: AuthUser, query: LeaveBalanceQuery) {
  const year = query.year ?? new Date().getFullYear();
  const rawRows = await analyticsRepo.findLeaveBalances({
    year,
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  });

  const byEmployee = new Map<number, {
    employeeId: number;
    employeeName: string;
    department: string | null;
    designation: string | null;
    balances: Record<string, Balance>;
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
        balances: {},
      };
      byEmployee.set(r.employeeId, row);
    }
    if (r.leaveType) {
      const total = r.total ?? 0;
      const taken = r.taken ?? 0;
      row.balances[r.leaveType] = { total, taken, remaining: total - taken };
    }
  }

  // Balance rows are created lazily (on first view or first approved leave),
  // so a missing row means the default allotment with nothing taken yet.
  for (const row of byEmployee.values()) {
    for (const type of BALANCE_LEAVE_TYPES) {
      if (!row.balances[type]) {
        const total = employeeRepo.DEFAULT_LEAVE_ALLOTMENT[type];
        row.balances[type] = { total, taken: 0, remaining: total };
      }
    }
  }

  return {
    year,
    leaveTypes: [...BALANCE_LEAVE_TYPES],
    rows: [...byEmployee.values()],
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
  const year = query.year ?? Number(today.slice(0, 4));
  const month = query.month ?? Number(today.slice(5, 7));
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  // Today isn't over yet, so the current month is counted through yesterday.
  const yesterday = previousDay(today);
  const to = monthEnd < yesterday ? monthEnd : yesterday;

  const roster = await analyticsRepo.findAttendanceRoster({
    employeeIds: await scopeFor(user),
    departmentId: query.departmentId,
  });
  const ids = roster.map(r => r.employeeId);
  const hasPeriod = from <= to;

  const [holidayDates, clockRows, leaveRows, isLate, settings] = await Promise.all([
    hasPeriod ? analyticsRepo.findHolidayDates(from, to) : Promise.resolve([]),
    hasPeriod ? analyticsRepo.findFirstClockIns(from, to, ids) : Promise.resolve([]),
    hasPeriod ? leaveRepo.findApprovedRangesForAllInRange(from, to) : Promise.resolve([]),
    buildLateChecker(),
    companySettingsRepo.find(),
  ]);

  const holidays = new Set(holidayDates);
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
        })
      : { workingDays: 0, present: 0, late: 0, leave: 0, absent: 0, attendancePct: null };
    return {
      employeeId: e.employeeId,
      employeeName: e.employeeName,
      department: e.department ?? e.departmentText ?? null,
      designation: e.designation ?? e.designationText ?? null,
      ...result,
      belowThreshold: result.attendancePct !== null && result.attendancePct < ATTENDANCE_THRESHOLD_PCT,
    };
  });

  return {
    from,
    to,
    thresholdPct: ATTENDANCE_THRESHOLD_PCT,
    lateTracking: !!settings?.work_start,
    holidays: hasPeriod ? holidayDates.filter(d => isWorkingDay(d, new Set())).length : 0,
    rows,
  };
}

/**
 * Payroll figures for one month, for every rostered employee.
 *
 * The single place the Reports hub reads payroll numbers from. Today it reuses
 * the live calculation behind /payroll/financial-report (current salary +
 * that month's overtime/leave adjustments − tax). When the pay-run module
 * lands, this should return a locked run's stored figures when one exists.
 */
export async function getPayrollForMonth(year: number, month: number) {
  const rows = await payrollService.buildFinancialReport(null, year, month);
  return rows.map(r => {
    const grossPay = r.base_salary + r.overtime_pay;
    const totalDeductions = r.deducted_amount + r.tax_amount;
    return {
      employeeId: r.id as number,
      employeeName: r.name as string,
      designation: (r.designation ?? null) as string | null,
      department: (r.department ?? null) as string | null,
      role: r.role as string,
      baseSalary: r.base_salary,
      overtimePay: r.overtime_pay,
      grossPay,
      leaveDeduction: r.deducted_amount,
      tax: r.tax_amount,
      totalDeductions,
      netPay: grossPay - totalDeductions,
    };
  });
}

export async function salarySheet(query: SalarySheetQuery) {
  const today = nepalDateString();
  const year = query.year ?? Number(today.slice(0, 4));
  const month = query.month ?? Number(today.slice(5, 7));

  let rows = await getPayrollForMonth(year, month);

  if (query.departmentId) {
    const departments = await departmentService.list();
    const name = departments.find(d => d.id === query.departmentId)?.name;
    rows = rows.filter(r => r.department === name);
  }
  if (query.employmentType) {
    const interns = query.employmentType === 'intern';
    rows = rows.filter(r => (r.role === 'intern') === interns);
  }

  return { year, month, rows };
}
