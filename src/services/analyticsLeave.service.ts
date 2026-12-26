// Leave reports: balances and the monthly leave sheet (Reports → Attendance).
import * as analyticsLeaveRepo from '../repositories/analyticsLeaveBalance.repository';
import * as leaveBalanceRepo from '../repositories/leaveBalance.repository';
import * as leaveTypeRepo from '../repositories/leaveType.repository';
import type { LeaveTypeRule } from '../repositories/leaveType.repository';
import type { LeaveBalanceQuery, LeaveMonthlyQuery } from '../dtos/analytics.dto';
import { availableSoFar, currentLeaveMonth, daysByMonth, earnedByMonth, keepsBalance, paidUnpaidByMonth, round1, yearAllotment, type StoredBalance } from '../pkg/leaveBalance';
import { leaveTypeApplies } from '../pkg/leaveTypes';
import { scopeFor, type AuthUser } from './reportScope';
import AppError from '../pkg/AppError';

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
  const now = currentLeaveMonth();
  return year < now.year ? 12 : year === now.year ? now.month : 0;
}

/** Every rostered employee in scope with this year's balances (see leaveBalance), keeping gender and start date for callers. */
async function balanceRows(user: AuthUser, query: LeaveBalanceQuery) {
  const thisYear = currentLeaveMonth().year;
  const year = query.year ?? thisYear;
  const filters = { year, employeeIds: await scopeFor(user), departmentId: query.departmentId };
  // Only active types that keep a balance (Settings → Leave Policy) are reported.
  const tracked = await leaveTypeRepo.findTracked();

  let rawRows = await analyticsLeaveRepo.findLeaveBalances(filters);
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
      for (const id of missing) await leaveBalanceRepo.seed(id, year);
      rawRows = await analyticsLeaveRepo.findLeaveBalances(filters);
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
  const types = await leaveTypeRepo.findRules();
  const offered = types.filter((t) => t.accrual !== 'none' || t.active);
  const type = query.leaveType
    ? types.find((t) => t.key === query.leaveType)
    : offered.find((t) => keepsBalance(t.accrual)) ?? offered[0];
  if (!type) throw new AppError(query.leaveType ? `Unknown leave type "${query.leaveType}"` : 'No leave types are set up', 400);

  const { year, rows } = await balanceRows(user, { year: query.year, departmentId: query.departmentId });
  const employeeIds = rows.map((r) => r.employeeId);
  const balance = keepsBalance(type.accrual);
  const [leaves, adjustments] = await Promise.all([
    analyticsLeaveRepo.findApprovedLeaves({ year, leaveType: type.key, employeeIds }),
    balance ? analyticsLeaveRepo.findAdjustmentsByMonth({ year, leaveType: type.key, employeeIds }) : Promise.resolve([]),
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
function toBalance(type: LeaveTypeRule, b: StoredBalance, year: number, month: number, startDate: string | null): Balance {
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
