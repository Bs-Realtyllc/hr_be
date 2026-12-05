import { asc, eq, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { employees, leaveBalances, leaveTypes } from '../../drizzle/schema';
import { keepsBalance, type Accrual } from '../pkg/leaveBalance';

const columns = {
  key: leaveTypes.key,
  name: leaveTypes.name,
  accrual: leaveTypes.accrual,
  days: leaveTypes.days,
  carryOver: leaveTypes.carryOver,
  carryOverLimit: leaveTypes.carryOverLimit,
  paid: leaveTypes.paid,
  appliesTo: leaveTypes.appliesTo,
  active: leaveTypes.active,
  sortOrder: leaveTypes.sortOrder,
};

export type LeaveTypeRow = {
  key: string;
  name: string;
  accrual: Accrual;
  days: number;
  carryOver: 'all' | 'limit' | 'none';
  carryOverLimit: number | null;
  paid: boolean;
  appliesTo: 'all' | 'female' | 'male';
  active: boolean;
  sortOrder: number;
};

export type LeaveTypeFields = Omit<LeaveTypeRow, 'key' | 'sortOrder'>;

/** Every type in display order; inactive ones only when asked. */
export async function findAll({ includeInactive = false } = {}): Promise<LeaveTypeRow[]> {
  const query = db.select(columns).from(leaveTypes);
  const rows = includeInactive ? await query.orderBy(asc(leaveTypes.sortOrder), asc(leaveTypes.name)) : await query.where(eq(leaveTypes.active, true)).orderBy(asc(leaveTypes.sortOrder), asc(leaveTypes.name));
  return rows as LeaveTypeRow[];
}

export async function findByKey(key: string): Promise<LeaveTypeRow | null> {
  const [row] = await db.select(columns).from(leaveTypes).where(eq(leaveTypes.key, key)).limit(1);
  return (row as LeaveTypeRow) ?? null;
}

/** Active types that keep a yearly balance (earned monthly or yearly). */
export async function findTracked(): Promise<LeaveTypeRow[]> {
  return (await findAll()).filter((t) => keepsBalance(t.accrual));
}

/**
 * SQL for a balance's whole-year allotment under a type's rule, for the
 * employee `e` in year `year` — the same as pkg/leaveBalance yearAllotment.
 */
export function allotmentSql(fields: Pick<LeaveTypeFields, 'accrual' | 'days'>, year: number) {
  if (fields.accrual === 'monthly') {
    return sql`ROUND(${fields.days} * (CASE
      WHEN ${employees.startDate} IS NULL OR YEAR(${employees.startDate}) < ${year} THEN 12
      WHEN YEAR(${employees.startDate}) = ${year} THEN 13 - MONTH(${employees.startDate})
      ELSE 0 END), 1)`;
  }
  return sql`(CASE WHEN ${employees.startDate} IS NOT NULL AND YEAR(${employees.startDate}) > ${year} THEN 0 ELSE ${fields.days} END)`;
}

export async function create(key: string, fields: LeaveTypeFields, actorId: number | null) {
  const [{ next }] = await db.select({ next: sql<number>`COALESCE(MAX(${leaveTypes.sortOrder}), 0) + 1` }).from(leaveTypes);
  await db.insert(leaveTypes).values({ key, ...fields, sortOrder: Number(next), updatedBy: actorId });
}

/**
 * Saves a type. When it keeps a balance, this year's balances follow the new
 * rule (taken and carried-over days stay as they are).
 */
export async function update(key: string, fields: LeaveTypeFields, year: number, actorId: number | null) {
  await db.transaction(async (tx) => {
    await tx.update(leaveTypes).set({ ...fields, updatedBy: actorId }).where(eq(leaveTypes.key, key));
    if (keepsBalance(fields.accrual)) {
      await tx.execute(sql`
        UPDATE ${leaveBalances} JOIN ${employees} ON ${employees.id} = ${leaveBalances.employeeId}
        SET ${leaveBalances.total} = ${allotmentSql(fields, year)}
        WHERE ${leaveBalances.leaveType} = ${key} AND ${leaveBalances.year} = ${year}`);
    }
  });
}
