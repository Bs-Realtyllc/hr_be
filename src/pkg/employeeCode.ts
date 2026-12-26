import { MULTI_TENANT } from '../config/tenancy';
import { currentTenant } from '../config/tenantDb';

/** Prefix of the original company's employee IDs, shown in the Team Directory. */
export const EMPLOYEE_CODE_PREFIX = 'GITGI-';

/** Company employee ID for an employees.id, e.g. at GITGI: 1 → GITGI-001, 1234 → GITGI-1234. */
export function employeeCode(id: number): string {
  const prefix = MULTI_TENANT ? currentTenant().employeeCodePrefix : EMPLOYEE_CODE_PREFIX;
  return `${prefix}${String(id).padStart(3, '0')}`;
}
