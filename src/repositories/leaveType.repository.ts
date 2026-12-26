import { eq, asc, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { employees, leaveBalances, leaveTypes } from '../../drizzle/schema';
import type { LeaveTypeInput } from '../dtos/leaveType.dto';
import { keepsBalance, type BalancePolicy } from '../pkg/leaveBalance';
import type { AppliesTo } from '../pkg/leaveTypes';

const cols = {
  key: leaveTypes.key,
  name: leaveTypes.name,
  accrual: leaveTypes.accrual,
  days: leaveTypes.days,
  carry_over: leaveTypes.carryOver,
  carry_over_limit: leaveTypes.carryOverLimit,
  paid: leaveTypes.paid,
  applies_to: leaveTypes.appliesTo,
  active: leaveTypes.active,
  sort_order: leaveTypes.sortOrder,
};

export async function findAll() {
  return db.select(cols).from(leaveTypes).orderBy(asc(leaveTypes.sortOrder), asc(leaveTypes.name));
}

export async function findActive() {
  return db.select(cols).from(leaveTypes)
    .where(eq(leaveTypes.active, true))
    .orderBy(asc(leaveTypes.sortOrder), asc(leaveTypes.name));
}

export async function findByKey(key: string) {
  const rows = await db.select(cols).from(leaveTypes).where(eq(leaveTypes.key, key)).limit(1);
  return rows[0] ?? null;
}

/** A leave type with its rule, as the balance calculations use it. */
export interface LeaveTypeRule extends BalancePolicy {
  key: string;
  name: string;
  paid: boolean;
  appliesTo: AppliesTo;
  active: boolean;
}

function toRule(row: Awaited<ReturnType<typeof findAll>>[number]): LeaveTypeRule {
  return {
    key: row.key,
    name: row.name,
    accrual: row.accrual,
    days: Number(row.days),
    carryOver: row.carry_over,
    carryOverLimit: row.carry_over_limit === null ? null : Number(row.carry_over_limit),
    paid: Boolean(row.paid),
    appliesTo: row.applies_to,
    active: Boolean(row.active),
  };
}

/** Every type with its rule, switched-off ones included, in display order. */
export async function findRules(): Promise<LeaveTypeRule[]> {
  return (await findAll()).map(toRule);
}

export async function findRule(key: string): Promise<LeaveTypeRule | null> {
  const row = await findByKey(key);
  return row ? toRule(row) : null;
}

/** Active types that keep a yearly balance (earned monthly or yearly). */
export async function findTracked(): Promise<LeaveTypeRule[]> {
  return (await findActive()).map(toRule).filter((t) => keepsBalance(t.accrual));
}

/** A type's whole-year days for the joined employee: the same as pkg/leaveBalance yearAllotment, in SQL. */
function allotmentSql(rule: Pick<BalancePolicy, 'accrual' | 'days'>, year: number) {
  if (rule.accrual === 'monthly') {
    return sql`ROUND(${rule.days} * (CASE
      WHEN ${employees.startDate} IS NULL OR YEAR(${employees.startDate}) < ${year} THEN 12
      WHEN YEAR(${employees.startDate}) = ${year} THEN 13 - MONTH(${employees.startDate})
      ELSE 0 END), 1)`;
  }
  return sql`(CASE WHEN ${employees.startDate} IS NOT NULL AND YEAR(${employees.startDate}) > ${year} THEN 0 ELSE ${rule.days} END)`;
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export async function create(data: LeaveTypeInput) {
  const existing = await findAll();
  const baseKey = slugify(data.name);
  let key = baseKey;
  const keys = new Set(existing.map((r) => r.key));
  let n = 2;
  while (keys.has(key)) {
    key = `${baseKey}_${n++}`;
  }
  const sortOrder = existing.length;
  await db.insert(leaveTypes).values({
    key,
    name: data.name,
    accrual: data.accrual,
    days: String(data.days),
    carryOver: data.carry_over,
    carryOverLimit: data.carry_over_limit != null ? String(data.carry_over_limit) : null,
    paid: data.paid,
    appliesTo: data.applies_to,
    active: data.active,
    sortOrder,
  } as any);
  return key;
}

/**
 * Saves a type. When its days change, this year's balances move by the same amount, so starting
 * balances set by an import are kept. Taken and carried-over days stay as they are.
 */
export async function update(key: string, data: LeaveTypeInput, before: LeaveTypeRule, year: number) {
  await db.transaction(async (tx) => {
    await tx.update(leaveTypes).set({
      name: data.name,
      accrual: data.accrual,
      days: String(data.days),
      carryOver: data.carry_over,
      carryOverLimit: data.carry_over_limit != null ? String(data.carry_over_limit) : null,
      paid: data.paid,
      appliesTo: data.applies_to,
      active: data.active,
    } as any).where(eq(leaveTypes.key, key));
    if (!keepsBalance(data.accrual) || (before.accrual === data.accrual && before.days === data.days)) return;
    const total = keepsBalance(before.accrual)
      ? sql`${leaveBalances.total} + ${allotmentSql(data, year)} - ${allotmentSql(before, year)}`
      : allotmentSql(data, year); // its old rows were never a balance
    await tx.execute(sql`
      UPDATE ${leaveBalances} JOIN ${employees} ON ${employees.id} = ${leaveBalances.employeeId}
      SET ${leaveBalances.total} = ${total}
      WHERE ${leaveBalances.leaveType} = ${key} AND ${leaveBalances.year} = ${year}`);
  });
}
