// Leave balances as of today, and an admin's changes to them: starting balances
// imported from the old sheet and manual corrections (Settings → Leave Balances).
import * as leaveRepo from '../repositories/leave.repository';
import * as leaveTypeRepo from '../repositories/leaveType.repository';
import * as employeeRepo from '../repositories/employee.repository';
import * as leaveBalanceRepo from '../repositories/leaveBalance.repository';
import type { LeaveTypeRow } from '../repositories/leaveType.repository';
import AppError from '../pkg/AppError';
import { availableIn, availableSoFar, keepsBalance, round1, type StoredBalance } from '../pkg/leaveBalance';
import type { AdjustInput, ImportInput } from '../dtos/leaveBalance.dto';

/** A balance row's numbers (the database gives decimals back as strings). */
export function storedOf(r: { carried_over?: unknown; adjusted?: unknown; total?: unknown; taken?: unknown }): StoredBalance {
  return {
    carriedOver: Number(r.carried_over ?? 0),
    adjusted: Number(r.adjusted ?? 0),
    total: Number(r.total ?? 0),
    taken: Number(r.taken ?? 0),
  };
}

function today() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/**
 * An employee's balances for this year, as of today: `total` is what's available
 * so far (carried over + adjustments + earned to date), `year_total` what it will be by December.
 */
export async function currentBalances(employeeId: number | string) {
  const { year, month } = today();
  await employeeRepo.seedLeaveBalances(employeeId, year);
  const [rows, types, emp] = await Promise.all([
    leaveRepo.findBalances(employeeId, year),
    leaveTypeRepo.findTracked(),
    employeeRepo.findById(employeeId),
  ]);
  const startDate = (emp as any)?.start_date ?? null;
  return rows.flatMap((r) => {
    const type = types.find((t) => t.key === r.leave_type);
    if (!type) return [];
    const b = storedOf(r);
    const total = availableSoFar(type, b, year, month, startDate);
    return [{
      leave_type: r.leave_type,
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

/** A type that keeps a balance (sick, …): only those can be adjusted. */
async function requireBalanceType(key: string): Promise<LeaveTypeRow> {
  const type = await leaveTypeRepo.findByKey(key);
  if (!type || !keepsBalance(type.accrual)) {
    throw new AppError(`"${key}" doesn't keep a balance, so it can't be adjusted`, 400);
  }
  return type;
}

async function requireEmployee(id: number) {
  const emp = await employeeRepo.findById(id);
  if (!emp) throw new AppError(`Unknown employee id ${id}`, 400);
  return emp as any;
}

/** Remaining today for one employee and type (creating the year's rows if needed). */
async function remainingToday(employeeId: number, type: LeaveTypeRow, startDate: string | null) {
  const { year, month } = today();
  await employeeRepo.seedLeaveBalances(employeeId, year);
  const row = await leaveRepo.findBalanceForType(employeeId, type.key, year);
  return availableIn(type, storedOf(row ?? {}), year, month, startDate);
}

/** Adds or takes away days from this year's balance, with a reason. */
export async function adjust(input: AdjustInput, actorId: number | null) {
  const type = await requireBalanceType(input.leave_type);
  const emp = await requireEmployee(input.employee_id);
  const { year } = today();
  await employeeRepo.seedLeaveBalances(input.employee_id, year);
  await leaveBalanceRepo.addAdjustments(
    [{ employeeId: input.employee_id, leaveType: type.key, year, days: input.days, reason: input.reason }],
    actorId,
  );
  return { remaining: await remainingToday(input.employee_id, type, emp.start_date ?? null) };
}

/**
 * Starting balances: sets what each employee has left today, per type, by
 * recording the difference from what the app has now as an adjustment. Rows
 * that already match change nothing. All rows are saved, or none.
 */
export async function importStarting(input: ImportInput, actorId: number | null) {
  const seen = new Set<string>();
  for (const r of input.rows) {
    const k = `${r.employee_id}:${r.leave_type}`;
    if (seen.has(k)) throw new AppError(`Employee ${r.employee_id} has "${r.leave_type}" more than once`, 400);
    seen.add(k);
  }
  const types = new Map<string, LeaveTypeRow>();
  for (const key of new Set(input.rows.map((r) => r.leave_type))) types.set(key, await requireBalanceType(key));
  const employees = new Map<number, any>();
  for (const id of new Set(input.rows.map((r) => r.employee_id))) employees.set(id, await requireEmployee(id));

  const { year } = today();
  const reason = input.reason?.trim() || 'Starting balance (import)';
  const items = [];
  for (const r of input.rows) {
    const current = await remainingToday(r.employee_id, types.get(r.leave_type)!, employees.get(r.employee_id).start_date ?? null);
    const days = round1(r.remaining - current);
    if (days !== 0) items.push({ employeeId: r.employee_id, leaveType: r.leave_type, year, days, reason: `${reason}: set to ${r.remaining}` });
  }
  await leaveBalanceRepo.addAdjustments(items, actorId);
  return { updated: items.length, unchanged: input.rows.length - items.length };
}

/** An employee's adjustments this year, newest first. */
export async function adjustments(employeeId: number) {
  await requireEmployee(employeeId);
  const rows = await leaveBalanceRepo.findAdjustments(employeeId, today().year);
  return rows.map((r) => ({
    id: r.id,
    leave_type: r.leaveType,
    days: Number(r.days),
    reason: r.reason,
    created_at: r.createdAt,
    created_by: r.createdByName ?? null,
  }));
}
