import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { employees, leaveBalanceAdjustments, leaveBalances } from '../../drizzle/schema';
import { carryInto, keepsBalance, round1, yearAllotment, yearEndLeftover, type StoredBalance } from '../pkg/leaveBalance';
import * as leaveTypeRepo from './leaveType.repository';

type Reader = Pick<typeof db, 'select'>;

const ofYear = (employeeId: number, year: number) => and(eq(leaveBalances.employeeId, employeeId), eq(leaveBalances.year, year));

async function adjustedByType(employeeId: number, year: number, conn: Reader = db): Promise<Map<string, number>> {
  const rows = await conn
    .select({ leaveType: leaveBalanceAdjustments.leaveType, days: sql<string>`SUM(${leaveBalanceAdjustments.days})` })
    .from(leaveBalanceAdjustments)
    .where(and(eq(leaveBalanceAdjustments.employeeId, employeeId), eq(leaveBalanceAdjustments.year, year)))
    .groupBy(leaveBalanceAdjustments.leaveType);
  return new Map(rows.map((r) => [r.leaveType, Number(r.days)]));
}

/** An employee's balances for a year, by leave type. */
export async function findStored(employeeId: number, year: number, conn: Reader = db): Promise<Map<string, StoredBalance>> {
  const rows = await conn.select().from(leaveBalances).where(ofYear(employeeId, year));
  const adjusted = await adjustedByType(employeeId, year, conn);
  return new Map(rows.map((r) => [r.leaveType, {
    carriedOver: Number(r.carriedOver),
    total: Number(r.total ?? 0),
    taken: Number(r.taken ?? 0),
    adjusted: adjusted.get(r.leaveType) ?? 0,
  }]));
}

/**
 * Creates an employee's balances for a year: one per type that keeps a balance, with the days
 * its rule gives and what carries over from last year. Safe to call again: existing rows are
 * left alone, so a type added mid-year still reaches everyone.
 */
export async function seed(employeeId: number, year: number) {
  const types = await leaveTypeRepo.findTracked();
  if (!types.length) return;
  const [emp] = await db.select({ startDate: employees.startDate }).from(employees).where(eq(employees.id, employeeId)).limit(1);
  const have = await db.select({ leaveType: leaveBalances.leaveType }).from(leaveBalances).where(ofYear(employeeId, year));
  const missing = types.filter((t) => !have.some((h) => h.leaveType === t.key));
  if (!missing.length) return;

  const lastYear = await findStored(employeeId, year - 1);
  const rows = missing.map((t) => {
    const prev = lastYear.get(t.key);
    return sql`(${employeeId}, ${t.key}, ${yearAllotment(t, year, emp?.startDate)}, 0, ${prev ? carryInto(t, yearEndLeftover(prev)) : 0}, ${year})`;
  });
  // IGNORE: someone else may have created them a moment ago.
  await db.execute(sql`INSERT IGNORE INTO leave_balances (employee_id, leave_type, total, taken, carried_over, year) VALUES ${sql.join(rows, sql`, `)}`);
}

/**
 * Unused days at the end of `year`, for the year-end bonus. Only types that keep a balance:
 * unused maternity or bereavement days are not leave owed.
 */
export async function unusedDays(employeeId: number, year: number): Promise<number> {
  const [stored, types] = await Promise.all([findStored(employeeId, year), leaveTypeRepo.findRules()]);
  return round1(types.reduce((sum, t) => {
    const b = keepsBalance(t.accrual) ? stored.get(t.key) : undefined;
    return sum + (b ? Math.max(yearEndLeftover(b), 0) : 0);
  }, 0));
}

/** After `year` changed: what carries into the next one, if its balance already exists. */
export async function refreshCarryOver(employeeId: number, leaveType: string, year: number) {
  const next = and(ofYear(employeeId, year + 1), eq(leaveBalances.leaveType, leaveType));
  const [exists] = await db.select({ id: leaveBalances.id }).from(leaveBalances).where(next).limit(1);
  if (!exists) return;
  const type = await leaveTypeRepo.findRule(leaveType);
  const stored = (await findStored(employeeId, year)).get(leaveType);
  if (type && stored) await db.update(leaveBalances).set({ carriedOver: carryInto(type, yearEndLeftover(stored)) }).where(next);
}

export interface NewAdjustment {
  employeeId: number;
  leaveType: string;
  year: number;
  days: number;
  reason: string;
}

/** Records adjustments, all or nothing. */
export async function addAdjustments(items: NewAdjustment[], actorId: number | null) {
  if (!items.length) return;
  await db.insert(leaveBalanceAdjustments).values(items.map((a) => ({ ...a, days: String(a.days), createdBy: actorId })));
}

/** An employee's adjustments for a year, newest first, with who made each. */
export async function findAdjustments(employeeId: number, year: number) {
  return db
    .select({
      id: leaveBalanceAdjustments.id,
      leave_type: leaveBalanceAdjustments.leaveType,
      days: leaveBalanceAdjustments.days,
      reason: leaveBalanceAdjustments.reason,
      created_at: leaveBalanceAdjustments.createdAt,
      created_by: employees.name,
    })
    .from(leaveBalanceAdjustments)
    .leftJoin(employees, eq(employees.id, leaveBalanceAdjustments.createdBy))
    .where(and(eq(leaveBalanceAdjustments.employeeId, employeeId), eq(leaveBalanceAdjustments.year, year)))
    .orderBy(desc(leaveBalanceAdjustments.createdAt), desc(leaveBalanceAdjustments.id));
}
