import * as workPolicyRepo from '../repositories/workPolicy.repository';
import type { WorkPolicyInput } from '../dtos/workPolicy.dto';

const DEFAULT = { weekly_off_days: [0, 6], overtime_cap_hours: 40, attendance_threshold_pct: 80 };

export async function get() {
  const row = await workPolicyRepo.get();
  if (!row) return DEFAULT;
  return row;
}

export async function update(data: WorkPolicyInput, actorId: number | null) {
  return workPolicyRepo.upsert(data, actorId);
}
