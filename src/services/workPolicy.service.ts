import * as workPolicyRepo from '../repositories/workPolicy.repository';
import type { WorkPolicySaveInput } from '../dtos/workPolicy.dto';

export async function get() {
  return workPolicyRepo.find();
}

export async function save(input: WorkPolicySaveInput, actorId: number | null) {
  const attendanceThresholdPct = input.attendanceThresholdPct ?? (await workPolicyRepo.find()).attendanceThresholdPct;
  await workPolicyRepo.save({ ...input, attendanceThresholdPct }, actorId);
}
