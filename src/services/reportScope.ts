import * as employeeRepo from '../repositories/employee.repository';

export interface AuthUser {
  id: number;
  role: string;
}

/**
 * Which employees a report may include for this user: admins see everyone
 * (undefined = no restriction), leads see themselves and their direct reports,
 * and anyone else (employee, intern) sees only themselves.
 */
export async function scopeFor(user: AuthUser): Promise<number[] | undefined> {
  if (user.role === 'admin') return undefined;
  if (user.role !== 'lead') return [user.id];
  const reportIds = await employeeRepo.findDirectReportIds(user.id);
  return [user.id, ...reportIds];
}
