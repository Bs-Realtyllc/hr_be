import { eq, and, sql, desc } from 'drizzle-orm';
import { db } from '../config/database';
import { payrollAdjustments, employees, designations } from '../../drizzle/schema';
import { paginatedResult, toOffset, type PaginationParams } from '../lib/pagination';

const payrollAdjustmentsColumns = {
  id: payrollAdjustments.id,
  employee_id: payrollAdjustments.employeeId,
  type: payrollAdjustments.type,
  title: payrollAdjustments.title,
  amount: payrollAdjustments.amount,
  year: payrollAdjustments.year,
  month: payrollAdjustments.month,
  reference_type: payrollAdjustments.referenceType,
  reference_id: payrollAdjustments.referenceId,
  notes: payrollAdjustments.notes,
  created_at: payrollAdjustments.createdAt,
};

function insertedId(result: any): number {
  return result[0].insertId as number;
}

export async function create({
  employee_id,
  type,
  title,
  amount,
  year,
  month,
  reference_type,
  reference_id,
  notes,
}: any, conn: Pick<typeof db, 'insert'> = db) {
  const result = await conn.insert(payrollAdjustments).values({
    employeeId: employee_id,
    type,
    title,
    amount: String(amount),
    year,
    month: month ?? null,
    referenceType: reference_type ?? null,
    referenceId: reference_id ?? null,
    notes: notes ?? null,
    createdAt: new Date(),
  } as any);
  return insertedId(result);
}

export async function findForEmployeePeriod(employeeId: number | string, year: number, month: number) {
  return db
    .select(payrollAdjustmentsColumns)
    .from(payrollAdjustments)
    .where(
      and(
        eq(payrollAdjustments.employeeId, Number(employeeId)),
        eq(payrollAdjustments.year, year),
        sql`(${payrollAdjustments.month} = ${month} OR ${payrollAdjustments.month} IS NULL)`
      )
    )
    .orderBy(desc(payrollAdjustments.createdAt));
}

export async function findAll(
  {
    employeeId,
    year,
    month,
  }: {
    employeeId?: number | string | null;
    year?: number | null;
    month?: number | null;
  },
  pagination: PaginationParams,
) {
  const conditions = [];
  if (employeeId) conditions.push(eq(payrollAdjustments.employeeId, Number(employeeId)));
  if (year) conditions.push(eq(payrollAdjustments.year, year));
  if (month) conditions.push(eq(payrollAdjustments.month, month));

  const where = conditions.length ? and(...conditions) : undefined;
  const { limit, offset } = toOffset(pagination);

  const [rows, [countRow]] = await Promise.all([
    db
      .select({
        ...payrollAdjustmentsColumns,
        employee_name: employees.name,
        designation: designations.title,
      })
      .from(payrollAdjustments)
      .innerJoin(employees, eq(payrollAdjustments.employeeId, employees.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(where)
      .orderBy(desc(payrollAdjustments.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql`COUNT(*)` }).from(payrollAdjustments).where(where),
  ]);
  return paginatedResult(rows, Number((countRow as any).count), pagination);
}

export async function summaryForPeriod(year: number, month: number) {
  const result: any = await db.execute(sql`
    SELECT employee_id,
           COALESCE(SUM(CASE WHEN type = 'overtime_pay'   AND month = ${month} THEN amount END), 0) AS overtime_pay,
           COALESCE(SUM(CASE WHEN type = 'leave_deduction' AND month = ${month} THEN amount END), 0) AS leave_deduction,
           COALESCE(SUM(CASE WHEN type = 'leave_bonus'     AND year = ${year}  THEN amount END), 0) AS leave_bonus
    FROM payroll_adjustments
    WHERE year = ${year}
    GROUP BY employee_id
  `);
  return result[0] as any[];
}

export async function existsBonusForYear(employeeId: number | string, year: number) {
  const rows = await db
    .select({ id: payrollAdjustments.id })
    .from(payrollAdjustments)
    .where(
      and(
        eq(payrollAdjustments.employeeId, Number(employeeId)),
        eq(payrollAdjustments.type, 'leave_bonus'),
        eq(payrollAdjustments.year, year)
      )
    )
    .limit(1);
  return !!rows[0];
}
