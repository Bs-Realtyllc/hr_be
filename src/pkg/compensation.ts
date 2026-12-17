/**
 * Picking which salary applied on a given date from employee_compensation_history.
 *
 * A change closes the old row with effective_to = the new row's effective_from,
 * so a row covers [effective_from, effective_to). Dates are 'YYYY-MM-DD' strings,
 * which compare correctly as plain strings.
 */
export interface CompensationRow {
  employeeId: number;
  salary: string | number;
  payFrequency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

/**
 * The row in effect on `asOf` for one employee's rows.
 *
 * Before the first recorded row we fall back to that first row: salaries are
 * dated the day an admin typed them in, which is often after the person joined,
 * so "no row yet" usually means "not entered yet", not "unpaid".
 * After the last row was closed with no replacement (salary cleared) → null.
 */
export function salaryInEffect(rows: CompensationRow[], asOf: string): CompensationRow | null {
  if (!rows.length) return null;
  const inEffect = rows.find(r => r.effectiveFrom <= asOf && (r.effectiveTo == null || r.effectiveTo > asOf));
  if (inEffect) return inEffect;
  const first = rows.reduce((a, b) => (b.effectiveFrom < a.effectiveFrom ? b : a));
  return asOf < first.effectiveFrom ? first : null;
}

/** salaryInEffect for every employee at once. */
export function salariesInEffect(rows: CompensationRow[], asOf: string): Map<number, CompensationRow | null> {
  const byEmployee = new Map<number, CompensationRow[]>();
  for (const r of rows) {
    const list = byEmployee.get(r.employeeId) ?? [];
    list.push(r);
    byEmployee.set(r.employeeId, list);
  }
  const result = new Map<number, CompensationRow | null>();
  for (const [id, list] of byEmployee) result.set(id, salaryInEffect(list, asOf));
  return result;
}
