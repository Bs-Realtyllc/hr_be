import { eq, and, sql } from 'drizzle-orm';
import { db } from '../config/database';
import { employees, employeeCompensationHistory, employeeTaxProfiles, departments, designations } from '../../drizzle/schema';

const ACTIVE_ROSTER = sql`${employees.status} NOT IN ('onboarding', 'terminated')`;

export async function findAllWithProfile(id: number | string | null | undefined, month: number, year: number) {
  return db
    .select({
      id: employees.id,
      name: employees.name,
      designation: designations.title,
      department: departments.name,
      role: employees.role,
      panNo: employees.panNo,
      salary: employeeCompensationHistory.salary,
      pay_frequency: employeeCompensationHistory.payFrequency,
      marital_status: employees.maritalStatus,
      retirement_scheme: employees.retirementScheme,
      amount: employeeTaxProfiles.amount,
      tax_amount: employeeTaxProfiles.taxAmount,
      tax_perc: employeeTaxProfiles.taxPerc,
    })
    .from(employees)
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .leftJoin(
      employeeCompensationHistory,
      and(eq(employeeCompensationHistory.employeeId, employees.id), sql`${employeeCompensationHistory.effectiveTo} IS NULL`)
    )
    .leftJoin(
      employeeTaxProfiles,
      and(
        eq(employeeTaxProfiles.panNo, employees.panNo),
        eq(employeeTaxProfiles.month, month),
        eq(employeeTaxProfiles.year, year)
      )
    )
    .where(id ? and(ACTIVE_ROSTER, eq(employees.id, Number(id))) : ACTIVE_ROSTER)
    .orderBy(employees.name);
}

export async function findPanNoById(id: number | string) {
  const rows = await db.select({ panNo: employees.panNo }).from(employees).where(eq(employees.id, Number(id))).limit(1);
  return rows[0]?.panNo || null;
}

export async function upsertProfile(
  panNo: string,
  month: number,
  year: number,
  { amount, tax_amount, tax_perc }: { amount: number | null; tax_amount: number | null; tax_perc: number | null },
  exec: { execute: typeof db.execute } = db,
) {
  await exec.execute(sql`
    INSERT INTO employee_tax_profiles (panNo, month, year, amount, tax_amount, tax_perc)
    VALUES (${panNo}, ${month}, ${year}, ${amount}, ${tax_amount}, ${tax_perc})
    ON DUPLICATE KEY UPDATE
      amount = VALUES(amount), tax_amount = VALUES(tax_amount), tax_perc = VALUES(tax_perc)
  `);
}
