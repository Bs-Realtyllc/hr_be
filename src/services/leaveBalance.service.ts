// Leave balances as of today, and an admin's changes to them: starting balances
// imported from a sheet and manual corrections (Settings → Leave Balances).
import * as leaveTypeRepo from '../repositories/leaveType.repository';
import type { LeaveTypeRule } from '../repositories/leaveType.repository';
import * as employeeRepo from '../repositories/employee.repository';
import * as leaveBalanceRepo from '../repositories/leaveBalance.repository';
import AppError from '../pkg/AppError';
import { availableIn, availableSoFar, currentLeaveMonth, keepsBalance, round1, yearAllotment, type StoredBalance } from '../pkg/leaveBalance';
import type { AdjustmentInput, ImportInput } from '../dtos/leaveBalance.dto';

/** The balance someone starts a year with when nothing is stored yet. */
export function newBalance(type: LeaveTypeRule, year: number, startDate: string | null): StoredBalance {
  return { carriedOver: 0, adjusted: 0, taken: 0, total: yearAllotment(type, year, startDate) };
}

/**
 * An employee's balances for this year, as of today: `total` is what's available so far
 * (carried over + adjustments + earned to date), `year_total` what it will be by December.
 */
export async function currentBalances(employeeId: number) {
  const { year, month } = currentLeaveMonth();
  await leaveBalanceRepo.seed(employeeId, year);
  const [stored, types, emp] = await Promise.all([
    leaveBalanceRepo.findStored(employeeId, year),
    leaveTypeRepo.findTracked(),
    employeeRepo.findById(employeeId),
  ]);
  return types.flatMap((type) => {
    const b = stored.get(type.key);
    if (!b) return [];
    const total = availableSoFar(type, b, year, month, emp?.start_date);
    return [{
      leave_type: type.key,
      total,
      taken: b.taken,
      remaining: round1(total - b.taken),
      carried_over: b.carriedOver,
      adjusted: b.adjusted,
      year_total: round1(b.carriedOver + b.adjusted + b.total),
      year,
    }];
  });
}

/** Only a type that keeps a balance can be adjusted. */
async function requireBalanceType(key: string): Promise<LeaveTypeRule> {
  const type = await leaveTypeRepo.findRule(key);
  if (!type || !type.active || !keepsBalance(type.accrual)) {
    throw new AppError(`"${type?.name ?? key}" doesn't keep a balance, so it can't be adjusted`, 400);
  }
  return type;
}

async function requireEmployee(id: number) {
  const emp = await employeeRepo.findById(id);
  if (!emp) throw new AppError(`Unknown employee id ${id}`, 400);
  return emp;
}

/** What one employee has left today (creating the year's balances if needed). */
async function remainingToday(employeeId: number, type: LeaveTypeRule, startDate: string | null) {
  const { year, month } = currentLeaveMonth();
  await leaveBalanceRepo.seed(employeeId, year);
  const stored = (await leaveBalanceRepo.findStored(employeeId, year)).get(type.key) ?? newBalance(type, year, startDate);
  return availableIn(type, stored, year, month, startDate);
}

export async function listAdjustments(employeeId: number) {
  return leaveBalanceRepo.findAdjustments(employeeId, currentLeaveMonth().year);
}

/** Adds or takes away days from this year's balance, with a reason. */
export async function addAdjustment(data: AdjustmentInput, actorId: number | null) {
  const type = await requireBalanceType(data.leave_type);
  const emp = await requireEmployee(data.employee_id);
  const { year } = currentLeaveMonth();
  await leaveBalanceRepo.addAdjustments([{ employeeId: data.employee_id, leaveType: type.key, year, days: data.days, reason: data.reason }], actorId);
  await leaveBalanceRepo.refreshCarryOver(data.employee_id, type.key, year);
  return { remaining: await remainingToday(data.employee_id, type, emp.start_date) };
}

/**
 * Sets what each employee has left today, by recording the difference from what the app has now
 * as an adjustment. Rows that already match change nothing. All rows are saved, or none.
 */
export async function importBalances(data: ImportInput, actorId: number | null) {
  const seen = new Set<string>();
  for (const r of data.rows) {
    const k = `${r.employee_id}:${r.leave_type}`;
    if (seen.has(k)) throw new AppError(`Employee ${r.employee_id} has "${r.leave_type}" more than once`, 400);
    seen.add(k);
  }
  const types = new Map<string, LeaveTypeRule>();
  for (const key of new Set(data.rows.map((r) => r.leave_type))) types.set(key, await requireBalanceType(key));
  const startDates = new Map<number, string | null>();
  for (const id of new Set(data.rows.map((r) => r.employee_id))) startDates.set(id, (await requireEmployee(id)).start_date);

  const { year } = currentLeaveMonth();
  const items: leaveBalanceRepo.NewAdjustment[] = [];
  for (const r of data.rows) {
    const now = await remainingToday(r.employee_id, types.get(r.leave_type)!, startDates.get(r.employee_id) ?? null);
    const days = round1(r.remaining - now);
    if (days !== 0) items.push({ employeeId: r.employee_id, leaveType: r.leave_type, year, days, reason: `Starting balance (import): set to ${r.remaining}` });
  }
  await leaveBalanceRepo.addAdjustments(items, actorId);
  for (const i of items) await leaveBalanceRepo.refreshCarryOver(i.employeeId, i.leaveType, year);
  return { updated: items.length, unchanged: data.rows.length - items.length };
}
