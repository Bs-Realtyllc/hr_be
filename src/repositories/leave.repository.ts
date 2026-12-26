import { eq, and, sql, desc, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/mysql-core';
import { db } from '../config/database';
import { leaveRequests, leaveBalances, employees, designations, departments, employeeDocuments } from '../../drizzle/schema';
import * as leaveBalanceRepo from './leaveBalance.repository';
import * as payrollAdjustmentRepo from './payrollAdjustment.repository';
import type { StoredBalance } from '../pkg/leaveBalance';
import { paginatedResult, toOffset, type PaginationParams } from '../lib/pagination';

const leaveRequestsColumns = {
  id: leaveRequests.id,
  employee_id: leaveRequests.employeeId,
  leave_type: leaveRequests.leaveType,
  start_date: leaveRequests.startDate,
  end_date: leaveRequests.endDate,
  half_day: leaveRequests.halfDay,
  unpaid_days: leaveRequests.unpaidDays,
  reason: leaveRequests.reason,
  status: leaveRequests.status,
  reviewed_by: leaveRequests.reviewedBy,
  reviewed_at: leaveRequests.reviewedAt,
  created_at: leaveRequests.createdAt,
  updated_at: leaveRequests.updatedAt,
  created_by: leaveRequests.createdBy,
  updated_by: leaveRequests.updatedBy,
};

function insertedId(result: any): number {
  return result[0].insertId as number;
}

const requester = alias(employees, 'lr_employee');
const reviewer = alias(employees, 'lr_reviewer');
const requesterDesignation = alias(designations, 'lr_employee_desig');
const requesterDepartment = alias(departments, 'lr_employee_dept');
const requesterDoc = alias(employeeDocuments, 'lr_employee_doc');

export async function findAllLeaveRequests() {
  return db.select(leaveRequestsColumns).from(leaveRequests);
}

export async function findWithNames(
  {
    employeeId,
    employeeIds,
    status,
  }: {
    employeeId?: number | string;
    employeeIds?: (number | string)[];
    status?: string;
  },
  pagination?: PaginationParams,
) {
  const conditions = [];
  if (employeeId) conditions.push(eq(leaveRequests.employeeId, Number(employeeId)));
  if (employeeIds?.length) conditions.push(inArray(leaveRequests.employeeId, employeeIds.map(Number)));
  if (status) conditions.push(eq(leaveRequests.status, status as any));

  const where = conditions.length ? and(...conditions) : undefined;

  const query = db
    .select({
      ...leaveRequestsColumns,
      employee_name: requester.name,
      designation: requesterDesignation.title,
      reviewer_name: reviewer.name,
    })
    .from(leaveRequests)
    .innerJoin(requester, eq(leaveRequests.employeeId, requester.id))
    .leftJoin(requesterDesignation, eq(requester.designationId, requesterDesignation.id))
    .leftJoin(reviewer, eq(leaveRequests.reviewedBy, reviewer.id))
    .where(where)
    .orderBy(desc(leaveRequests.createdAt));

  if (!pagination) {
    return query;
  }

  const { limit, offset } = toOffset(pagination);
  const [rows, [countRow]] = await Promise.all([
    query.limit(limit).offset(offset),
    db.select({ count: sql`COUNT(*)` }).from(leaveRequests).where(where),
  ]);
  return paginatedResult(rows, Number((countRow as any).count), pagination);
}

/** Everyone's whole-year days and days taken, over the types that keep a balance. */
export async function findBalanceTotalsForYear(year: number) {
  const result: any = await db.execute(sql`
    SELECT e.id AS employee_id, e.name AS employee_name,
           COALESCE(SUM(lb.total + lb.carried_over), 0) + COALESCE((
             SELECT SUM(a.days) FROM leave_balance_adjustments a
             JOIN leave_types t ON t.\`key\` = a.leave_type AND t.active AND t.accrual IN ('monthly', 'yearly')
             WHERE a.employee_id = e.id AND a.year = ${year}
           ), 0) AS total_leaves,
           COALESCE(SUM(lb.taken), 0) AS total_taken
    FROM employees e
    LEFT JOIN leave_balances lb ON lb.employee_id = e.id AND lb.year = ${year}
      AND lb.leave_type IN (SELECT \`key\` FROM leave_types WHERE active AND accrual IN ('monthly', 'yearly'))
    WHERE e.status NOT IN ('onboarding', 'terminated')
    GROUP BY e.id, e.name
    ORDER BY e.name
  `);
  return result[0] as any[];
}

export async function findApprovedRangesForAllInRange(rangeStart: string, rangeEnd: string) {
  return db
    .select({ employee_id: leaveRequests.employeeId, start_date: leaveRequests.startDate, end_date: leaveRequests.endDate, half_day: leaveRequests.halfDay })
    .from(leaveRequests)
    .where(
      and(
        eq(leaveRequests.status, 'approved'),
        sql`${leaveRequests.startDate} <= ${rangeEnd}`,
        sql`${leaveRequests.endDate} >= ${rangeStart}`
      )
    );
}

export async function findOutToday(today: string) {
  return db
    .select({
      name: requester.name,
      designation: requesterDesignation.title,
      profile_picture: requesterDoc.filename,
      leave_type: leaveRequests.leaveType,
      end_date: leaveRequests.endDate,
    })
    .from(leaveRequests)
    .innerJoin(requester, eq(leaveRequests.employeeId, requester.id))
    .leftJoin(requesterDesignation, eq(requester.designationId, requesterDesignation.id))
    .leftJoin(requesterDoc, and(eq(requesterDoc.empId, requester.id), eq(requesterDoc.name, 'profile_picture')))
    .where(and(eq(leaveRequests.status, 'approved'), sql`${today} BETWEEN ${leaveRequests.startDate} AND ${leaveRequests.endDate}`));
}

export async function findOutInRange(rangeStart: string, rangeEnd: string) {
  return db
    .select({
      name: requester.name,
      designation: requesterDesignation.title,
      leave_type: leaveRequests.leaveType,
      start_date: leaveRequests.startDate,
      end_date: leaveRequests.endDate,
    })
    .from(leaveRequests)
    .innerJoin(requester, eq(leaveRequests.employeeId, requester.id))
    .leftJoin(requesterDesignation, eq(requester.designationId, requesterDesignation.id))
    .where(
      and(
        eq(leaveRequests.status, 'approved'),
        sql`${leaveRequests.startDate} <= ${rangeEnd}`,
        sql`${leaveRequests.endDate} >= ${rangeStart}`
      )
    );
}

export async function findOverlapping(
  employeeId: number | string,
  startDate: string,
  endDate: string,
  excludeId?: number | string
) {
  const conditions = [
    eq(leaveRequests.employeeId, Number(employeeId)),
    sql`${leaveRequests.status} IN ('pending', 'approved')`,
    sql`${leaveRequests.startDate} <= ${endDate}`,
    sql`${leaveRequests.endDate} >= ${startDate}`,
  ];
  if (excludeId !== undefined) {
    conditions.push(sql`${leaveRequests.id} != ${Number(excludeId)}`);
  }
  const rows = await db
    .select({ id: leaveRequests.id })
    .from(leaveRequests)
    .where(and(...conditions))
    .limit(1);
  return rows[0] || null;
}

export async function create(
  { employee_id, leave_type, start_date, end_date, half_day, reason }: any,
  actorId: number | null = null
) {
  const result = await db.insert(leaveRequests).values({
    employeeId: employee_id,
    leaveType: leave_type,
    startDate: start_date,
    endDate: end_date,
    halfDay: Boolean(half_day),
    reason,
    createdBy: actorId,
    updatedBy: actorId,
    createdAt: new Date(),
  } as any);
  return insertedId(result);
}

export async function findById(id: number | string) {
  const rows = await db.select(leaveRequestsColumns).from(leaveRequests).where(eq(leaveRequests.id, Number(id))).limit(1);
  return rows[0] || null;
}

export async function findWithEmployeeById(id: number | string) {
  const rows = await db
    .select({
      ...leaveRequestsColumns,
      employee_name: requester.name,
      designation: requesterDesignation.title,
      department: requesterDepartment.name,
    })
    .from(leaveRequests)
    .innerJoin(requester, eq(leaveRequests.employeeId, requester.id))
    .leftJoin(requesterDesignation, eq(requester.designationId, requesterDesignation.id))
    .leftJoin(requesterDepartment, eq(requester.departmentId, requesterDepartment.id))
    .where(eq(leaveRequests.id, Number(id)))
    .limit(1);
  return rows[0] || null;
}

interface PendingLeave {
  id: number;
  employee_id: number;
  leave_type: string;
  start_date: string;
  end_date: string;
  half_day: boolean;
}

export interface Settlement {
  /** Days that come off the balance. */
  paid: number;
  unpaid: number;
  /** Salary deduction for the unpaid days. */
  payrollAdjustment: Parameters<typeof payrollAdjustmentRepo.create>[0] | null;
}

/**
 * Approves a pending request and settles its days in one step: all of it is saved, or none.
 * `settle` gets the balance after any other approval has finished. Returns false when the
 * request is no longer pending or was edited since `leave` was read.
 */
export async function approvePending(
  leave: PendingLeave,
  reviewerId: number,
  year: number,
  settle: (balance: StoredBalance | null) => Settlement,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(leaveRequests)
      .set({ status: 'approved', reviewedBy: reviewerId, reviewedAt: new Date(), updatedBy: reviewerId })
      .where(and(
        eq(leaveRequests.id, leave.id),
        eq(leaveRequests.status, 'pending'),
        eq(leaveRequests.leaveType, leave.leave_type),
        eq(leaveRequests.startDate, leave.start_date),
        eq(leaveRequests.endDate, leave.end_date),
        eq(leaveRequests.halfDay, leave.half_day),
      ));
    if (claimed.affectedRows === 0) return false;

    // Another leave of this person approved at the same moment waits here for its turn.
    const balanceRow = and(eq(leaveBalances.employeeId, leave.employee_id), eq(leaveBalances.leaveType, leave.leave_type), eq(leaveBalances.year, year));
    await tx.select({ id: leaveBalances.id }).from(leaveBalances).where(balanceRow).for('update');
    const stored = await leaveBalanceRepo.findStored(leave.employee_id, year, tx);

    const { paid, unpaid, payrollAdjustment } = settle(stored.get(leave.leave_type) ?? null);
    if (unpaid > 0) await tx.update(leaveRequests).set({ unpaidDays: unpaid }).where(eq(leaveRequests.id, leave.id));
    if (paid > 0) await tx.update(leaveBalances).set({ taken: sql`${leaveBalances.taken} + ${paid}` }).where(balanceRow);
    if (payrollAdjustment) await payrollAdjustmentRepo.create(payrollAdjustment, tx);
    return true;
  });
}

export async function approveExternally(id: number | string) {
  await db.update(leaveRequests).set({ status: 'approved', reviewedAt: new Date() }).where(eq(leaveRequests.id, Number(id)));
}

export async function findApprovedForEmployeeInRange(employeeId: number | string, startDate: string, endDate: string) {
  const rows = await db
    .select({ id: leaveRequests.id })
    .from(leaveRequests)
    .where(
      and(
        eq(leaveRequests.employeeId, Number(employeeId)),
        eq(leaveRequests.status, 'approved'),
        eq(leaveRequests.startDate, startDate),
        eq(leaveRequests.endDate, endDate)
      )
    )
    .limit(1);
  return rows[0] || null;
}

const stillPending = (id: number | string) => and(eq(leaveRequests.id, Number(id)), eq(leaveRequests.status, 'pending'));

/** This and the two below only touch a pending request, and return false when it no longer is. */
export async function reject(id: number | string, reviewerId: number): Promise<boolean> {
  const [result] = await db
    .update(leaveRequests)
    .set({ status: 'rejected', reviewedBy: reviewerId, reviewedAt: new Date(), updatedBy: reviewerId })
    .where(stillPending(id));
  return result.affectedRows > 0;
}

export async function incrementBalanceTaken(employeeId: number | string, leaveType: string, year: number, days: number) {
  await db
    .update(leaveBalances)
    .set({ taken: sql`${leaveBalances.taken} + ${days}` })
    .where(
      and(
        eq(leaveBalances.employeeId, Number(employeeId)),
        eq(leaveBalances.leaveType, leaveType as any),
        eq(leaveBalances.year, year)
      )
    );
}

export async function update(
  id: number | string,
  { leave_type, start_date, end_date, half_day, reason }: any,
  actorId: number | null = null
): Promise<boolean> {
  const [result] = await db
    .update(leaveRequests)
    .set({ leaveType: leave_type, startDate: start_date, endDate: end_date, halfDay: half_day, reason, updatedBy: actorId })
    .where(stillPending(id));
  return result.affectedRows > 0;
}

export async function remove(id: number | string): Promise<boolean> {
  const [result] = await db.delete(leaveRequests).where(stillPending(id));
  return result.affectedRows > 0;
}
