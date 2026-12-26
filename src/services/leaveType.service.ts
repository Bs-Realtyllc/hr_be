import * as leaveTypeRepo from '../repositories/leaveType.repository';
import type { LeaveTypeInput } from '../dtos/leaveType.dto';
import AppError from '../pkg/AppError';
import { currentLeaveMonth } from '../pkg/leaveBalance';

export async function list(all: boolean) {
  return all ? leaveTypeRepo.findAll() : leaveTypeRepo.findActive();
}

export async function create(data: LeaveTypeInput) {
  return leaveTypeRepo.create(data);
}

export async function update(key: string, data: LeaveTypeInput) {
  const existing = await leaveTypeRepo.findRule(key);
  if (!existing) throw new AppError('Leave type not found', 404);
  await leaveTypeRepo.update(key, data, existing, currentLeaveMonth().year);
}
