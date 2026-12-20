import * as leaveBalanceRepo from '../repositories/leaveBalance.repository';
import type { AdjustmentInput, ImportInput } from '../dtos/leaveBalance.dto';

export async function listAdjustments(employeeId: number) {
  return leaveBalanceRepo.findAdjustments(employeeId);
}

export async function addAdjustment(data: AdjustmentInput, actorId: number | null) {
  await leaveBalanceRepo.addAdjustment(data, actorId);
  const year = new Date().getFullYear();
  const remaining = await leaveBalanceRepo.getRemainingAfterAdjustment(data.employee_id, data.leave_type, year);
  return { remaining };
}

export async function importBalances(data: ImportInput) {
  const year = new Date().getFullYear();
  return leaveBalanceRepo.bulkImport(data.rows, year);
}
