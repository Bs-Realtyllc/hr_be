import { and, asc, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../config/database';
import {
  bsCalendar,
  designations,
  employeeCompensationHistory,
  employeeOffboarding,
  employees,
  leaveRequests,
  overtimeRequests,
  payRunItems,
  payRuns,
  payrollAdjustments,
} from '../../drizzle/schema';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Tx;

export const PAY_RUN_ADJUSTMENT_TYPES = ['bonus', 'allowance', 'deduction', 'fine'] as const;
export type PayRunAdjustmentType = (typeof PAY_RUN_ADJUSTMENT_TYPES)[number];

// ── BS calendar ─────────────────────────────────────────────────────────────

export async function findCalendarMonth(bsYear: number, bsMonth: number) {
  const [row] = await db
    .select()
    .from(bsCalendar)
    .where(and(eq(bsCalendar.bsYear, bsYear), eq(bsCalendar.bsMonth, bsMonth)))
    .limit(1);
  return row || null;
}

export async function findCalendarMonthContaining(adDate: string) {
  const [row] = await db
    .select()
    .from(bsCalendar)
    .where(and(lte(bsCalendar.startDate, adDate), gte(bsCalendar.endDate, adDate)))
    .limit(1);
  return row || null;
}

export async function listCalendarByFiscalYear(fiscalYear: string) {
  return db
    .select()
    .from(bsCalendar)
    .where(eq(bsCalendar.fiscalYear, fiscalYear))
    .orderBy(asc(bsCalendar.startDate));
}

export async function listFiscalYears() {
  const rows = await db
    .selectDistinct({ fiscalYear: bsCalendar.fiscalYear })
    .from(bsCalendar)
    .orderBy(asc(bsCalendar.fiscalYear));
  return rows.map((r) => r.fiscalYear);
}

// ── Inputs for calculation ──────────────────────────────────────────────────

/**
 * Employees on the books at some point in [periodStart, periodEnd]: joined on or before the
 * period end, and not gone before it starts. "Gone" = a non-cancelled offboarding whose last
 * working day is before the period, or terminated with no offboarding record at all.
 */
export async function findEligibleEmployees(periodStart: string, periodEnd: string) {
  const exit = db
    .select({
      empId: employeeOffboarding.empId,
      exitDate: sql<string>`MIN(${employeeOffboarding.lastWorkingDay})`.as('exit_date'),
    })
    .from(employeeOffboarding)
    .where(ne(employeeOffboarding.status, 'cancelled'))
    .groupBy(employeeOffboarding.empId)
    .as('exit');

  return db
    .select({
      id: employees.id,
      name: employees.name,
      designation: designations.title,
      panNo: employees.panNo,
      startDate: employees.startDate,
      exitDate: exit.exitDate,
      retirementScheme: employees.retirementScheme,
      maritalStatus: employees.maritalStatus,
    })
    .from(employees)
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .leftJoin(exit, eq(exit.empId, employees.id))
    .where(
      and(
        or(isNull(employees.startDate), lte(employees.startDate, periodEnd)),
        or(isNull(exit.exitDate), gte(exit.exitDate, periodStart)),
        or(ne(employees.status, 'terminated'), sql`${exit.exitDate} IS NOT NULL`),
      ),
    )
    .orderBy(asc(employees.name));
}

/** Salary version per employee: latest effective_from ≤ period end that is still in force at period start. */
export async function findCompensationsForPeriod(empIds: number[], periodStart: string, periodEnd: string) {
  if (!empIds.length) return new Map<number, { id: number; salary: number; payFrequency: string }>();
  const rows = await db
    .select({
      id: employeeCompensationHistory.id,
      employeeId: employeeCompensationHistory.employeeId,
      salary: employeeCompensationHistory.salary,
      payFrequency: employeeCompensationHistory.payFrequency,
      effectiveFrom: employeeCompensationHistory.effectiveFrom,
    })
    .from(employeeCompensationHistory)
    .where(
      and(
        inArray(employeeCompensationHistory.employeeId, empIds),
        lte(employeeCompensationHistory.effectiveFrom, periodEnd),
        or(isNull(employeeCompensationHistory.effectiveTo), gte(employeeCompensationHistory.effectiveTo, periodStart)),
      ),
    )
    .orderBy(desc(employeeCompensationHistory.effectiveFrom), desc(employeeCompensationHistory.id));

  const byEmp = new Map<number, { id: number; salary: number; payFrequency: string }>();
  for (const r of rows) {
    if (!byEmp.has(r.employeeId)) byEmp.set(r.employeeId, { id: r.id, salary: Number(r.salary), payFrequency: r.payFrequency });
  }
  return byEmp;
}

/** Approved unpaid leave overlapping the period, as calendar days inside it, per employee. */
export async function findUnpaidLeaveDays(empIds: number[], periodStart: string, periodEnd: string) {
  const out = new Map<number, number>();
  if (!empIds.length) return out;
  const rows = await db
    .select({
      employeeId: leaveRequests.employeeId,
      days: sql<number>`DATEDIFF(LEAST(${leaveRequests.endDate}, ${periodEnd}), GREATEST(${leaveRequests.startDate}, ${periodStart})) + 1`,
    })
    .from(leaveRequests)
    .where(
      and(
        inArray(leaveRequests.employeeId, empIds),
        eq(leaveRequests.status, 'approved'),
        eq(leaveRequests.payType, 'unpaid'),
        lte(leaveRequests.startDate, periodEnd),
        gte(leaveRequests.endDate, periodStart),
      ),
    );
  for (const r of rows) out.set(r.employeeId, (out.get(r.employeeId) || 0) + Math.max(Number(r.days), 0));
  return out;
}

/**
 * Approved overtime worked inside the period. `amount` is set on approval ('worked') or on
 * reconciliation ('planned'); a planned request still waiting for reconciliation has no amount
 * yet and is flagged instead of paid.
 */
export async function findOvertimeForPeriod(empIds: number[], periodStart: string, periodEnd: string) {
  const out = new Map<number, { amount: number; unreconciled: boolean }>();
  if (!empIds.length) return out;
  const rows = await db
    .select({
      employeeId: overtimeRequests.employeeId,
      amount: sql<string>`COALESCE(SUM(${overtimeRequests.amount}), 0)`,
      unreconciled: sql<number>`SUM(${overtimeRequests.amount} IS NULL)`,
    })
    .from(overtimeRequests)
    .where(
      and(
        inArray(overtimeRequests.employeeId, empIds),
        eq(overtimeRequests.status, 'approved'),
        gte(overtimeRequests.workDate, periodStart),
        lte(overtimeRequests.workDate, periodEnd),
      ),
    )
    .groupBy(overtimeRequests.employeeId);
  for (const r of rows) out.set(r.employeeId, { amount: Number(r.amount), unreconciled: Number(r.unreconciled) > 0 });
  return out;
}

/** bonus / allowance / deduction / fine adjustments entered for the BS month, summed per employee. */
export async function findAdjustmentTotals(bsYear: number, bsMonth: number) {
  const rows = await db
    .select({
      employeeId: payrollAdjustments.employeeId,
      type: payrollAdjustments.type,
      total: sql<string>`SUM(ABS(${payrollAdjustments.amount}))`,
    })
    .from(payrollAdjustments)
    .where(
      and(
        eq(payrollAdjustments.bsYear, bsYear),
        eq(payrollAdjustments.bsMonth, bsMonth),
        inArray(payrollAdjustments.type, [...PAY_RUN_ADJUSTMENT_TYPES]),
      ),
    )
    .groupBy(payrollAdjustments.employeeId, payrollAdjustments.type);

  const out = new Map<number, { allowances: number; bonus: number; otherDeductions: number }>();
  for (const r of rows) {
    const t = out.get(r.employeeId) || { allowances: 0, bonus: 0, otherDeductions: 0 };
    const v = Number(r.total);
    if (r.type === 'allowance') t.allowances += v;
    else if (r.type === 'bonus') t.bonus += v;
    else t.otherDeductions += v; // deduction, fine
    out.set(r.employeeId, t);
  }
  return out;
}

// ── Adjustments (BS month) ──────────────────────────────────────────────────

export async function listAdjustments(bsYear: number, bsMonth: number) {
  return db
    .select({
      id: payrollAdjustments.id,
      employee_id: payrollAdjustments.employeeId,
      employee_name: employees.name,
      type: payrollAdjustments.type,
      title: payrollAdjustments.title,
      amount: payrollAdjustments.amount,
      bs_year: payrollAdjustments.bsYear,
      bs_month: payrollAdjustments.bsMonth,
      notes: payrollAdjustments.notes,
      created_at: payrollAdjustments.createdAt,
    })
    .from(payrollAdjustments)
    .innerJoin(employees, eq(payrollAdjustments.employeeId, employees.id))
    .where(
      and(
        eq(payrollAdjustments.bsYear, bsYear),
        eq(payrollAdjustments.bsMonth, bsMonth),
        inArray(payrollAdjustments.type, [...PAY_RUN_ADJUSTMENT_TYPES]),
      ),
    )
    .orderBy(asc(employees.name), asc(payrollAdjustments.id));
}

export async function createAdjustment(data: {
  employeeId: number;
  type: PayRunAdjustmentType;
  title: string;
  amount: number;
  bsYear: number;
  bsMonth: number;
  adYear: number;
  adMonth: number;
  notes: string | null;
}) {
  const result = await db.insert(payrollAdjustments).values({
    employeeId: data.employeeId,
    type: data.type,
    title: data.title,
    amount: String(Math.abs(data.amount)),
    year: data.adYear,
    month: data.adMonth,
    bsYear: data.bsYear,
    bsMonth: data.bsMonth,
    notes: data.notes,
  });
  return result[0].insertId as number;
}

export async function findAdjustmentById(id: number) {
  const [row] = await db
    .select({ id: payrollAdjustments.id, type: payrollAdjustments.type, bsYear: payrollAdjustments.bsYear, bsMonth: payrollAdjustments.bsMonth })
    .from(payrollAdjustments)
    .where(eq(payrollAdjustments.id, id))
    .limit(1);
  return row || null;
}

export async function deleteAdjustment(id: number) {
  await db.delete(payrollAdjustments).where(eq(payrollAdjustments.id, id));
}

// ── Pay runs ────────────────────────────────────────────────────────────────

const RUN_COLUMNS = {
  id: payRuns.id,
  code: payRuns.code,
  bs_year: payRuns.bsYear,
  bs_month: payRuns.bsMonth,
  month_name: bsCalendar.monthName,
  start_date: bsCalendar.startDate,
  end_date: bsCalendar.endDate,
  days_in_month: bsCalendar.daysInMonth,
  fiscal_year: payRuns.fiscalYear,
  status: payRuns.status,
  total_gross: payRuns.totalGross,
  total_net: payRuns.totalNet,
  employee_count: payRuns.employeeCount,
  paid_on: payRuns.paidOn,
  locked_at: payRuns.lockedAt,
  created_by: payRuns.createdBy,
  created_at: payRuns.createdAt,
};

const runJoin = and(eq(payRuns.bsYear, bsCalendar.bsYear), eq(payRuns.bsMonth, bsCalendar.bsMonth));

export async function findRunByPeriod(bsYear: number, bsMonth: number) {
  const [row] = await db
    .select({ id: payRuns.id, status: payRuns.status })
    .from(payRuns)
    .where(and(eq(payRuns.bsYear, bsYear), eq(payRuns.bsMonth, bsMonth)))
    .limit(1);
  return row || null;
}

export async function createRun(data: { code: string; bsYear: number; bsMonth: number; fiscalYear: string; createdBy: number }) {
  const result = await db.insert(payRuns).values({ ...data, status: 'open' });
  return result[0].insertId as number;
}

export async function findRunById(id: number, exec: Executor = db) {
  const [row] = await exec.select(RUN_COLUMNS).from(payRuns).innerJoin(bsCalendar, runJoin).where(eq(payRuns.id, id)).limit(1);
  return row || null;
}

export async function listRuns(filter: { fiscalYear: string; status?: string | null; page: number; pageSize: number }) {
  const where = and(
    eq(payRuns.fiscalYear, filter.fiscalYear),
    filter.status ? eq(payRuns.status, filter.status as any) : undefined,
  );
  const [items, [{ total }]] = await Promise.all([
    db
      .select(RUN_COLUMNS)
      .from(payRuns)
      .innerJoin(bsCalendar, runJoin)
      .where(where)
      .orderBy(desc(bsCalendar.startDate))
      .limit(filter.pageSize)
      .offset((filter.page - 1) * filter.pageSize),
    db.select({ total: sql<number>`COUNT(*)` }).from(payRuns).where(where),
  ]);
  return { items, total: Number(total) };
}

/** Moves a run between statuses only if it is still in `from` — false means someone else got there first. */
export async function transitionRun(
  id: number,
  from: 'open' | 'processing' | 'paid',
  to: 'open' | 'processing' | 'paid' | 'locked',
  extra: Partial<{ paidOn: string | null; lockedAt: Date | null; totalGross: string | null; totalNet: string | null; employeeCount: number | null }> = {},
  exec: Executor = db,
): Promise<boolean> {
  const result = await exec
    .update(payRuns)
    .set({ status: to, ...extra })
    .where(and(eq(payRuns.id, id), eq(payRuns.status, from)));
  return result[0].affectedRows > 0;
}

export async function lockRunForUpdate(id: number, tx: Tx) {
  const [row] = await tx.select({ id: payRuns.id, status: payRuns.status }).from(payRuns).where(eq(payRuns.id, id)).limit(1).for('update');
  return row || null;
}

// ── Items ───────────────────────────────────────────────────────────────────

export type NewItem = typeof payRunItems.$inferInsert;

export async function upsertItems(items: NewItem[], tx: Executor) {
  if (!items.length) return;
  const keep = (col: string) => sql.raw(`VALUES(\`${col}\`)`);
  await tx
    .insert(payRunItems)
    .values(items)
    .onDuplicateKeyUpdate({
      set: {
        compensationId: keep('compensation_id'),
        daysInMonth: keep('days_in_month'),
        paidDays: keep('paid_days'),
        unpaidLeaveDays: keep('unpaid_leave_days'),
        baseSalary: keep('base_salary'),
        overtimePay: keep('overtime_pay'),
        allowances: keep('allowances'),
        bonus: keep('bonus'),
        leaveDeduction: keep('leave_deduction'),
        grossSalary: keep('gross_salary'),
        pfEmployee: keep('pf_employee'),
        pfEmployer: keep('pf_employer'),
        ssfEmployee: keep('ssf_employee'),
        ssfEmployer: keep('ssf_employer'),
        tdsAmount: keep('tds_amount'),
        otherDeductions: keep('other_deductions'),
        netSalary: keep('net_salary'),
        warnings: keep('warnings'),
      },
    });
}

/** Removes items for employees no longer eligible (all items when keepEmpIds is empty). */
export async function deleteItemsExcept(payRunId: number, keepEmpIds: number[], tx: Executor) {
  await tx
    .delete(payRunItems)
    .where(
      and(
        eq(payRunItems.payRunId, payRunId),
        keepEmpIds.length ? sql`${payRunItems.empId} NOT IN (${sql.join(keepEmpIds.map((i) => sql`${i}`), sql`, `)})` : undefined,
      ),
    );
}

export async function sumItems(payRunId: number, tx: Executor) {
  const [row] = await tx
    .select({
      totalGross: sql<string>`COALESCE(SUM(${payRunItems.grossSalary}), 0)`,
      totalNet: sql<string>`COALESCE(SUM(${payRunItems.netSalary}), 0)`,
      count: sql<number>`COUNT(*)`,
    })
    .from(payRunItems)
    .where(eq(payRunItems.payRunId, payRunId));
  return { totalGross: String(row.totalGross), totalNet: String(row.totalNet), count: Number(row.count) };
}

const ITEM_COLUMNS = {
  id: payRunItems.id,
  emp_id: payRunItems.empId,
  name: employees.name,
  employee_code: employees.employeeId,
  designation: designations.title,
  pan_no: employees.panNo,
  retirement_scheme: employees.retirementScheme,
  compensation_id: payRunItems.compensationId,
  days_in_month: payRunItems.daysInMonth,
  paid_days: payRunItems.paidDays,
  unpaid_leave_days: payRunItems.unpaidLeaveDays,
  base_salary: payRunItems.baseSalary,
  overtime_pay: payRunItems.overtimePay,
  allowances: payRunItems.allowances,
  bonus: payRunItems.bonus,
  leave_deduction: payRunItems.leaveDeduction,
  gross_salary: payRunItems.grossSalary,
  pf_employee: payRunItems.pfEmployee,
  pf_employer: payRunItems.pfEmployer,
  ssf_employee: payRunItems.ssfEmployee,
  ssf_employer: payRunItems.ssfEmployer,
  tds_amount: payRunItems.tdsAmount,
  other_deductions: payRunItems.otherDeductions,
  net_salary: payRunItems.netSalary,
  warnings: payRunItems.warnings,
};

export async function findItems(payRunId: number, exec: Executor = db) {
  return exec
    .select(ITEM_COLUMNS)
    .from(payRunItems)
    .innerJoin(employees, eq(payRunItems.empId, employees.id))
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .where(eq(payRunItems.payRunId, payRunId))
    .orderBy(asc(employees.name));
}

/** One employee's items on paid/locked runs in a fiscal year (payslips), oldest month first. */
export async function findSlips(empId: number, fiscalYear: string) {
  return db
    .select({
      ...ITEM_COLUMNS,
      run_id: payRuns.id,
      run_code: payRuns.code,
      bs_year: payRuns.bsYear,
      bs_month: payRuns.bsMonth,
      month_name: bsCalendar.monthName,
      start_date: bsCalendar.startDate,
      end_date: bsCalendar.endDate,
      fiscal_year: payRuns.fiscalYear,
      status: payRuns.status,
      paid_on: payRuns.paidOn,
    })
    .from(payRunItems)
    .innerJoin(payRuns, eq(payRunItems.payRunId, payRuns.id))
    .innerJoin(bsCalendar, runJoin)
    .innerJoin(employees, eq(payRunItems.empId, employees.id))
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .where(and(eq(payRunItems.empId, empId), eq(payRuns.fiscalYear, fiscalYear), inArray(payRuns.status, ['paid', 'locked'])))
    .orderBy(asc(bsCalendar.startDate));
}
