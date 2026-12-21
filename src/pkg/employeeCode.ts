/** Prefix of the company employee ID shown in the Team Directory. */
export const EMPLOYEE_CODE_PREFIX = 'GITGI-';

/** Company employee ID for an employees.id: 1 → GITGI-001, 1234 → GITGI-1234. */
export function employeeCode(id: number): string {
  return `${EMPLOYEE_CODE_PREFIX}${String(id).padStart(3, '0')}`;
}
