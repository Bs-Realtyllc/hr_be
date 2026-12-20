import { sql } from 'drizzle-orm';
import { db } from '../config/database';

export async function getLeaveBalanceReport(year: number, departmentId: number | null) {
  // Active leave types that keep a balance, in sort order
  const typesRaw: any = await db.execute(sql`
    SELECT \`key\`, name, accrual, days, carry_over, carry_over_limit, applies_to
    FROM leave_types
    WHERE active = true AND accrual != 'none'
    ORDER BY sort_order, name
  `);
  const types: any[] = typesRaw[0];

  if (!types.length) {
    return { year, leaveTypes: [], leaveTypeNames: {}, rows: [] };
  }

  const leaveTypeKeys = types.map((t: any) => t.key);
  const leaveTypeNames: Record<string, string> = {};
  for (const t of types) leaveTypeNames[t.key] = t.name;

  // Active employees (optionally filtered by department)
  const empRows: any = await db.execute(sql`
    SELECT e.id, e.name, e.gender,
           d.name AS department,
           des.title AS designation
    FROM employees e
    LEFT JOIN departments d ON d.id = e.department_id
    LEFT JOIN designations des ON des.id = e.designation_id
    WHERE e.status NOT IN ('onboarding','terminated')
    ${departmentId ? sql`AND e.department_id = ${departmentId}` : sql``}
    ORDER BY e.name
  `);
  const emps: any[] = empRows[0];

  if (!emps.length) {
    return { year, leaveTypes: leaveTypeKeys, leaveTypeNames, rows: [] };
  }

  const empIds = emps.map((e: any) => e.id);

  // All balances for the year
  const balRaw: any = await db.execute(sql`
    SELECT employee_id, leave_type, total, taken
    FROM leave_balances
    WHERE year = ${year} AND employee_id IN (${sql.join(empIds.map((id: number) => sql`${id}`), sql`, `)})
  `);
  const balRows: any[] = balRaw[0];

  // All adjustments (summed per employee+type)
  const adjRaw: any = await db.execute(sql`
    SELECT employee_id, leave_type, SUM(days) AS total_adj
    FROM leave_balance_adjustments
    WHERE employee_id IN (${sql.join(empIds.map((id: number) => sql`${id}`), sql`, `)})
    GROUP BY employee_id, leave_type
  `);
  const adjRows: any[] = adjRaw[0];

  // Index by employeeId+type
  const balMap = new Map<string, { total: number; taken: number }>();
  for (const r of balRows) {
    balMap.set(`${r.employee_id}:${r.leave_type}`, { total: Number(r.total ?? 0), taken: Number(r.taken ?? 0) });
  }
  const adjMap = new Map<string, number>();
  for (const r of adjRows) {
    adjMap.set(`${r.employee_id}:${r.leave_type}`, Number(r.total_adj ?? 0));
  }

  const rows = emps.map((emp: any) => {
    const balances: Record<string, any> = {};
    let totalTaken = 0;

    for (const lt of types) {
      // Skip gender-specific types
      if (lt.applies_to === 'female' && emp.gender === 'male') continue;
      if (lt.applies_to === 'male' && emp.gender === 'female') continue;

      const key = lt.key;
      const bal = balMap.get(`${emp.id}:${key}`) ?? { total: 0, taken: 0 };
      const adj = adjMap.get(`${emp.id}:${key}`) ?? 0;
      const remaining = bal.total - bal.taken + adj;

      // yearTotal: for monthly types compute full-year allocation; for yearly use days directly
      let yearTotal = bal.total;
      if (lt.accrual === 'monthly') {
        yearTotal = Number(lt.days) * 12;
      } else if (lt.accrual === 'yearly') {
        yearTotal = Number(lt.days);
      }

      balances[key] = {
        total: bal.total,
        taken: bal.taken,
        remaining,
        carriedOver: 0,
        adjusted: adj,
        yearTotal,
      };

      totalTaken += bal.taken;
    }

    return {
      employeeId: emp.id,
      employeeName: emp.name,
      department: emp.department ?? null,
      designation: emp.designation ?? null,
      balances,
      totalTaken,
    };
  });

  return { year, leaveTypes: leaveTypeKeys, leaveTypeNames, rows };
}
